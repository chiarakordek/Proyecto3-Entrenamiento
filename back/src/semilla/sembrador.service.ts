import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash } from 'bcryptjs';
import { DataSource, Repository, type EntityManager, type EntityTarget, type ObjectLiteral } from 'typeorm';
import { RONDAS_BCRYPT } from '../auth/auth.service';
import { GRUPOS_POR_TIPO, NOMBRE_GRUPO, NOMBRE_TIPO, TIPOS } from '../dominio/clasificacion';
import { EjercicioEntidad, GrupoMuscularEntidad, TipoEjercicioEntidad } from '../entidades/catalogo.entidades';
import { AlumnoEntidad, EntrenadorEntidad, ObjetivoEntidad, RegistroPesoEntidad } from '../entidades/personas.entidades';
import { DetallePlanEntidad, DiaPlanEntidad, PlanEntrenamientoEntidad } from '../entidades/plan.entidades';
import { SerieRegistradaEntidad, SesionEntidad } from '../entidades/sesion.entidades';
import { LogroObtenidoEntidad } from '../entidades/logro.entidad';
import { LogrosService } from '../logros/logros.service';
import { partirNombre } from '../lectura/ensamblador';
import { crearSemilla } from './semilla';

/** Orden de borrado: primero lo que referencia, después lo referenciado (claves foráneas). */
const ORDEN_BORRADO: EntityTarget<ObjectLiteral>[] = [
  LogroObtenidoEntidad,
  SerieRegistradaEntidad,
  SesionEntidad,
  DetallePlanEntidad,
  DiaPlanEntidad,
  PlanEntrenamientoEntidad,
  RegistroPesoEntidad,
  ObjetivoEntidad,
  AlumnoEntidad,
  EntrenadorEntidad,
  EjercicioEntidad,
];

async function insertarEnTandas<T extends ObjectLiteral>(m: EntityManager, entidad: EntityTarget<T>, filas: T[], tanda = 100) {
  for (let i = 0; i < filas.length; i += tanda) await m.getRepository(entidad).insert(filas.slice(i, i + tanda) as never);
}

/**
 * Datos de prueba (los mismos que usaba el front). Se cargan solos si la base está vacía,
 * o a pedido con `npm run seed`, que borra todo y los vuelve a crear.
 * Todos los usuarios de prueba tienen la contraseña SEMILLA_PASSWORD del .env.
 */
@Injectable()
export class SembradorService implements OnApplicationBootstrap {
  private readonly log = new Logger('Semilla');

  constructor(
    private readonly db: DataSource,
    @InjectRepository(EntrenadorEntidad) private readonly entrenadores: Repository<EntrenadorEntidad>,
    @InjectRepository(AlumnoEntidad) private readonly alumnos: Repository<AlumnoEntidad>,
    private readonly logros: LogrosService,
  ) {}

  async onApplicationBootstrap() {
    // En la base en memoria (tests) se activan las claves foráneas, como en MySQL.
    if (this.db.options.type === 'sqljs') await this.db.query('PRAGMA foreign_keys = ON');
    await this.asegurarClasificacion();
    if ((await this.entrenadores.count()) === 0 && (await this.alumnos.count()) === 0) {
      await this.sembrar();
      this.log.log('Base vacía: se cargaron los datos de prueba.');
    }
    // Backfill: si la base ya tenía sesiones, se calculan los logros que corresponderían.
    await this.logros.sincronizarTodos();
  }

  /** TipoEjercicio y GrupoMuscular son datos de referencia fijos (clasificación del documento). */
  async asegurarClasificacion() {
    await this.db.getRepository(TipoEjercicioEntidad).save(TIPOS.map((t) => ({ id: t, nombre: NOMBRE_TIPO[t] })));
    await this.db
      .getRepository(GrupoMuscularEntidad)
      .save(TIPOS.flatMap((t) => GRUPOS_POR_TIPO[t].map((g) => ({ id: g, tipoEjercicioId: t, nombre: NOMBRE_GRUPO[g] }))));
  }

  async reiniciar() {
    await this.db.transaction(async (m) => {
      for (const entidad of ORDEN_BORRADO) await m.createQueryBuilder().delete().from(entidad).execute();
    });
    await this.asegurarClasificacion();
    await this.sembrar();
    await this.logros.sincronizarTodos();
  }

  async sembrar() {
    const s = crearSemilla();
    const passwordHash = await hash(process.env.SEMILLA_PASSWORD || 'entrenar123', RONDAS_BCRYPT);
    const ahora = new Date().toISOString();

    await this.db.transaction(async (m) => {
      await insertarEnTandas(
        m,
        EntrenadorEntidad,
        s.entrenadores.map((e) => ({ id: e.id, ...partirNombre(e.nombre), email: e.email, passwordHash, fechaAlta: ahora })),
      );
      await insertarEnTandas(
        m,
        AlumnoEntidad,
        s.alumnos.map((a) => ({ id: a.id, ...partirNombre(a.nombre), email: a.email, passwordHash, entrenadorId: a.entrenadorId ?? null, fechaAlta: a.altaEn })),
      );
      await insertarEnTandas(
        m,
        ObjetivoEntidad,
        s.alumnos
          .filter((a) => a.meta)
          .map((a) => ({
            id: `obj-${a.id}`,
            alumnoId: a.id,
            objetivo: a.meta!.objetivo,
            pesoActualKg: a.meta!.pesoActualKg,
            pesoIdealKg: a.meta!.pesoIdealKg ?? null,
            fechaDefinicion: a.meta!.definidaEn,
          })),
      );
      await insertarEnTandas(
        m,
        RegistroPesoEntidad,
        s.alumnos.flatMap((a) => (a.pesos ?? []).map((p, i) => ({ id: `peso-${a.id}-${i + 1}`, alumnoId: a.id, fecha: p.fecha, pesoKg: p.kg }))),
      );
      await insertarEnTandas(
        m,
        EjercicioEntidad,
        s.ejercicios.map((e) => ({
          id: e.id,
          nombre: e.nombre,
          descripcionTecnica: e.descripcion,
          grupoMuscularId: e.grupo,
          medicion: e.medicion,
          equipo: e.equipo ?? null,
          videoUrl: e.videoUrl ?? null,
        })),
      );
      await insertarEnTandas(
        m,
        PlanEntrenamientoEntidad,
        s.planes.map((p) => ({
          id: p.id,
          entrenadorId: p.entrenadorId,
          alumnoId: p.alumnoId,
          nombre: p.nombre,
          estado: p.estado,
          fechaInicio: p.vigenciaDesde,
          fechaFin: p.vigenciaHasta,
          creadoEn: p.creadoEn,
        })),
      );
      await insertarEnTandas(
        m,
        DiaPlanEntidad,
        s.planes.flatMap((p) => p.dias.map((d) => ({ id: `${p.id}-d${d.numero}`, planId: p.id, numeroDia: d.numero, titulo: d.titulo ?? null }))),
      );
      await insertarEnTandas(
        m,
        DetallePlanEntidad,
        s.planes.flatMap((p) =>
          p.dias.flatMap((d) =>
            d.items.map((it, i) => ({
              id: it.id,
              diaPlanId: `${p.id}-d${d.numero}`,
              ejercicioId: it.ejercicioId,
              orden: i + 1,
              series: it.series,
              repeticiones: it.repeticiones ?? null,
              repeticionesMax: it.repeticionesMax ?? null,
              tiempoSeg: it.tiempoSeg ?? null,
              descansoSeg: it.descansoSeg,
              pesoSugeridoKg: it.cargaKg ?? null,
              notasTecnicas: it.notas ?? null,
            })),
          ),
        ),
      );
      await insertarEnTandas(
        m,
        SesionEntidad,
        s.sesiones.map((x) => ({
          id: x.id,
          alumnoId: x.alumnoId,
          diaPlanId: `${x.planId}-d${x.dia}`,
          fechaHoraInicio: x.iniciadaEn,
          fechaHoraFin: x.cerradaEn ?? null,
          esfuerzoPercibido: x.esfuerzo ?? null,
          comentarios: x.comentario ?? null,
        })),
      );
      await insertarEnTandas(
        m,
        SerieRegistradaEntidad,
        s.sesiones.flatMap((x) =>
          x.ejercicios.flatMap((e) =>
            e.series.map((serie) => ({
              id: `${x.id}-${e.itemId}-${serie.numero}`.slice(0, 40),
              sesionId: x.id,
              detallePlanId: e.itemId,
              numeroSerie: serie.numero,
              pesoRealKg: serie.pesoKg ?? null,
              repeticionesRealizadas: serie.repeticiones ?? null,
              tiempoRealSeg: serie.tiempoSeg ?? null,
            })),
          ),
        ),
      );
    });
  }
}
