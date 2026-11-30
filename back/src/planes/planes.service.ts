import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository, type EntityManager } from 'typeorm';
import { AlumnosService } from '../alumnos/alumnos.service';
import { error, ErrorDominio } from '../comun/errores';
import { ahora, nuevoId } from '../comun/util';
import { validarPlan } from '../dominio/reglas';
import type { DiaPlan, ItemPlan, NumeroDia, Plan } from '../dominio/tipos';
import { EjercicioEntidad } from '../entidades/catalogo.entidades';
import { DetallePlanEntidad, DiaPlanEntidad, PlanEntrenamientoEntidad } from '../entidades/plan.entidades';
import { SerieRegistradaEntidad } from '../entidades/sesion.entidades';
import { aEjercicio } from '../lectura/ensamblador';
import { LecturaService } from '../lectura/lectura.service';
import type { GuardarPlanDto } from './dto';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const texto = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** Reconstruye los 3 días solo con campos conocidos y tipos correctos (nada extra se guarda). */
function diasLimpios(entrada: unknown): [DiaPlan, DiaPlan, DiaPlan] {
  if (!Array.isArray(entrada) || entrada.length !== 3) throw error('plan', 'Un plan tiene exactamente 3 días.');
  return entrada.map((d, i) => {
    const items = Array.isArray(d?.items) ? d.items : [];
    return {
      numero: (i + 1) as NumeroDia,
      ...(texto(d?.titulo, 80) ? { titulo: texto(d.titulo, 80) } : {}),
      items: items.slice(0, 30).map((it: Record<string, unknown>): ItemPlan => {
        const limpio: ItemPlan = {
          id: texto(it?.id, 40) ?? nuevoId('it'),
          ejercicioId: String(it?.ejercicioId ?? ''),
          series: num(it?.series) ?? 0,
          descansoSeg: num(it?.descansoSeg) ?? 0,
        };
        for (const k of ['repeticiones', 'repeticionesMax', 'tiempoSeg', 'cargaKg'] as const) {
          const v = num(it?.[k]);
          if (v !== undefined) limpio[k] = v;
        }
        const notas = texto(it?.notas, 300);
        if (notas) limpio.notas = notas;
        return limpio;
      }),
    };
  }) as [DiaPlan, DiaPlan, DiaPlan];
}

@Injectable()
export class PlanesService {
  constructor(
    @InjectRepository(PlanEntrenamientoEntidad) private readonly planes: Repository<PlanEntrenamientoEntidad>,
    @InjectRepository(EjercicioEntidad) private readonly ejercicios: Repository<EjercicioEntidad>,
    private readonly alumnos: AlumnosService,
    private readonly lectura: LecturaService,
    private readonly db: DataSource,
  ) {}

  /**
   * Guarda un plan (nuevo o existente) en plan_entrenamiento, dia_plan y detalle_plan.
   * Con asignar=true queda ACTIVO y el plan activo anterior del alumno pasa a FINALIZADO.
   * otrosAlumnoIds: el documento pide asignar "a uno o varios alumnos"; cada uno recibe su copia.
   * Devuelve todos los planes del entrenador.
   */
  async guardar(entrenadorId: string, dto: GuardarPlanDto): Promise<Plan[]> {
    const entrada = dto.plan as unknown as Record<string, unknown>;
    const plan: Plan = {
      id: texto(entrada.id, 40) ?? nuevoId('plan'),
      nombre: texto(entrada.nombre, 120) ?? '',
      entrenadorId,
      alumnoId: String(entrada.alumnoId ?? ''),
      dias: diasLimpios(entrada.dias),
      vigenciaDesde: String(entrada.vigenciaDesde ?? '').slice(0, 10),
      vigenciaHasta: String(entrada.vigenciaHasta ?? '').slice(0, 10),
      estado: 'BORRADOR',
      creadoEn: ahora(),
    };

    const catalogo = (await this.ejercicios.find()).map(aEjercicio);
    const errores = validarPlan(plan, catalogo);
    if (errores.length) throw new ErrorDominio(errores);

    await this.alumnos.alumnoDe(entrenadorId, plan.alumnoId);
    const otros = [...new Set(dto.otrosAlumnoIds ?? [])].filter((id) => id !== plan.alumnoId);
    for (const id of otros) await this.alumnos.alumnoDe(entrenadorId, id);

    const existente = await this.planes.findOneBy({ id: plan.id });
    if (existente) {
      if (existente.entrenadorId !== entrenadorId) throw error('plan', 'Ese plan es de otro entrenador.');
      if (existente.alumnoId !== plan.alumnoId) throw error('plan', 'Un plan existente no se puede pasar a otro alumno: asignale una copia.');
      plan.creadoEn = existente.creadoEn;
    }
    plan.estado = dto.asignar ? 'ACTIVO' : existente?.estado === 'ACTIVO' ? 'ACTIVO' : 'BORRADOR';

    await this.db.transaction(async (m) => {
      await this.escribir(m, plan, Boolean(existente));
      if (dto.asignar) {
        for (const alumnoId of otros) {
          await this.escribir(
            m,
            {
              ...plan,
              id: nuevoId('plan'),
              alumnoId,
              creadoEn: ahora(),
              dias: plan.dias.map((d) => ({ ...d, items: d.items.map((i) => ({ ...i, id: nuevoId('it') })) })) as Plan['dias'],
            },
            false,
          );
        }
      }
    });

    return this.lectura.planesDonde({ entrenadorId });
  }

  private async escribir(m: EntityManager, plan: Plan, existe: boolean) {
    const repoPlan = m.getRepository(PlanEntrenamientoEntidad);
    const repoDia = m.getRepository(DiaPlanEntidad);
    const repoDetalle = m.getRepository(DetallePlanEntidad);
    const repoSerie = m.getRepository(SerieRegistradaEntidad);

    // Un alumno tiene un solo plan activo: el anterior pasa a finalizado.
    if (plan.estado === 'ACTIVO') {
      await repoPlan.update({ alumnoId: plan.alumnoId, estado: 'ACTIVO', id: Not(plan.id) }, { estado: 'FINALIZADO' });
    }
    await repoPlan.save({
      id: plan.id,
      entrenadorId: plan.entrenadorId,
      alumnoId: plan.alumnoId,
      nombre: plan.nombre,
      estado: plan.estado,
      fechaInicio: plan.vigenciaDesde,
      fechaFin: plan.vigenciaHasta,
      creadoEn: plan.creadoEn,
    });

    const diasActuales = existe ? await repoDia.findBy({ planId: plan.id }) : [];
    const detallesActuales = diasActuales.length ? await repoDetalle.findBy({ diaPlanId: In(diasActuales.map((d) => d.id)) }) : [];
    const conSeries = new Set(
      detallesActuales.length
        ? (await repoSerie.find({ where: { detallePlanId: In(detallesActuales.map((d) => d.id)) }, select: { detallePlanId: true } })).map(
            (s) => s.detallePlanId,
          )
        : [],
    );

    // Ids de ítems: se respetan si son de este plan; si alguien manda el id de otro plan, se genera uno nuevo.
    const propios = new Set(detallesActuales.map((d) => d.id));
    const tomados = plan.dias.flatMap((d) => d.items.map((i) => i.id)).filter((id) => !propios.has(id));
    const ajenos = new Set(tomados.length ? (await repoDetalle.findBy({ id: In(tomados) })).map((d) => d.id) : []);

    const quedan = new Set<string>();
    for (const dia of plan.dias) {
      const diaId = diasActuales.find((d) => d.numeroDia === dia.numero)?.id ?? `${plan.id}-d${dia.numero}`;
      await repoDia.save({ id: diaId, planId: plan.id, numeroDia: dia.numero, titulo: dia.titulo ?? null });

      for (const [orden, item] of dia.items.entries()) {
        const id = ajenos.has(item.id) ? nuevoId('it') : item.id;
        const anterior = detallesActuales.find((d) => d.id === id);
        if (anterior && conSeries.has(id) && (anterior.ejercicioId !== item.ejercicioId || anterior.diaPlanId !== diaId)) {
          throw error(
            `item-${id}`,
            'Ese ejercicio ya tiene series registradas: no se puede cambiar por otro ni pasar a otro día. Para sustituirlo, armá un plan nuevo (el actual queda en el historial).',
          );
        }
        quedan.add(id);
        await repoDetalle.save({
          id,
          diaPlanId: diaId,
          ejercicioId: item.ejercicioId,
          orden: orden + 1,
          series: item.series,
          repeticiones: item.repeticiones ?? null,
          repeticionesMax: item.repeticionesMax ?? null,
          tiempoSeg: item.tiempoSeg ?? null,
          descansoSeg: item.descansoSeg,
          pesoSugeridoKg: item.cargaKg ?? null,
          notasTecnicas: item.notas ?? null,
        });
      }
    }

    const sacados = detallesActuales.filter((d) => !quedan.has(d.id));
    const conHistorial = sacados.filter((d) => conSeries.has(d.id));
    if (conHistorial.length) {
      throw error(
        'plan',
        'Sacaste ejercicios que ya tienen series registradas. Para sustituirlos, armá un plan nuevo: el actual queda en el historial.',
      );
    }
    if (sacados.length) await repoDetalle.delete({ id: In(sacados.map((d) => d.id)) });
  }
}
