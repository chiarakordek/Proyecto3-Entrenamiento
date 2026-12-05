import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { error, ErrorDominio, noEncontrado } from '../comun/errores';
import { ahora, nuevoId } from '../comun/util';
import { validarCierreSesion, type ErrorRegla } from '../dominio/reglas';
import type { NumeroDia, Sesion } from '../dominio/tipos';
import { DetallePlanEntidad, DiaPlanEntidad, PlanEntrenamientoEntidad } from '../entidades/plan.entidades';
import { SerieRegistradaEntidad, SesionEntidad } from '../entidades/sesion.entidades';
import { LecturaService } from '../lectura/lectura.service';
import { LogrosService } from '../logros/logros.service';
import type { SerieDto } from './dto';

@Injectable()
export class SesionesService {
  constructor(
    @InjectRepository(SesionEntidad) private readonly sesiones: Repository<SesionEntidad>,
    @InjectRepository(SerieRegistradaEntidad) private readonly series: Repository<SerieRegistradaEntidad>,
    @InjectRepository(PlanEntrenamientoEntidad) private readonly planes: Repository<PlanEntrenamientoEntidad>,
    @InjectRepository(DiaPlanEntidad) private readonly dias: Repository<DiaPlanEntidad>,
    @InjectRepository(DetallePlanEntidad) private readonly detalles: Repository<DetallePlanEntidad>,
    private readonly lectura: LecturaService,
    private readonly logros: LogrosService,
    private readonly db: DataSource,
  ) {}

  /** Inicia el día elegido del plan activo. Si ya hay una sesión abierta, devuelve esa. */
  async iniciar(alumnoId: string, planId: string, dia: NumeroDia): Promise<Sesion> {
    const abierta = await this.sesiones.findOneBy({ alumnoId, fechaHoraFin: IsNull() });
    if (abierta) return (await this.lectura.sesion(abierta.id))!;
    const plan = await this.planes.findOneBy({ id: planId });
    if (!plan || plan.alumnoId !== alumnoId) throw noEncontrado('El plan');
    if (plan.estado !== 'ACTIVO') throw error('plan', 'Ese plan ya no está activo.');
    const diaPlan = await this.dias.findOneBy({ planId, numeroDia: dia });
    if (!diaPlan) throw noEncontrado('El día del plan');
    const id = nuevoId('ses');
    await this.sesiones.insert({
      id,
      alumnoId,
      diaPlanId: diaPlan.id,
      fechaHoraInicio: ahora(),
      fechaHoraFin: null,
      esfuerzoPercibido: null,
      comentarios: null,
    });
    return (await this.lectura.sesion(id))!;
  }

  async registrarSerie(alumnoId: string, sesionId: string, dto: SerieDto): Promise<Sesion> {
    const errores: ErrorRegla[] = [];
    if (dto.pesoKg !== undefined && (dto.pesoKg < 0 || dto.pesoKg > 500)) errores.push({ campo: 'pesoKg', mensaje: 'El peso va de 0 a 500 kg.' });
    if (dto.repeticiones !== undefined && (dto.repeticiones < 0 || dto.repeticiones > 200)) {
      errores.push({ campo: 'repeticiones', mensaje: 'Las repeticiones van de 0 a 200.' });
    }
    if (dto.tiempoSeg !== undefined && (dto.tiempoSeg < 0 || dto.tiempoSeg > 7200)) errores.push({ campo: 'tiempoSeg', mensaje: 'El tiempo va de 0 a 2 horas.' });
    if (dto.pesoKg === undefined && dto.repeticiones === undefined && dto.tiempoSeg === undefined) {
      errores.push({ campo: 'serie', mensaje: 'Indicá peso y repeticiones, o el tiempo.' });
    }
    if (errores.length) throw new ErrorDominio(errores);

    const sesion = await this.abiertaDe(alumnoId, sesionId);
    await this.detalleDe(sesion, dto.itemId);
    const previas = await this.series.countBy({ sesionId, detallePlanId: dto.itemId });
    await this.series.insert({
      id: nuevoId('ser'),
      sesionId,
      detallePlanId: dto.itemId,
      numeroSerie: previas + 1,
      pesoRealKg: dto.pesoKg ?? null,
      repeticionesRealizadas: dto.repeticiones ?? null,
      tiempoRealSeg: dto.tiempoSeg ?? null,
    });
    return (await this.lectura.sesion(sesionId))!;
  }

  async deshacerSerie(alumnoId: string, sesionId: string, itemId: string): Promise<Sesion> {
    const sesion = await this.abiertaDe(alumnoId, sesionId);
    await this.detalleDe(sesion, itemId);
    const ultima = await this.series.findOne({ where: { sesionId, detallePlanId: itemId }, order: { numeroSerie: 'DESC' } });
    if (ultima) await this.series.delete({ id: ultima.id });
    return (await this.lectura.sesion(sesionId))!;
  }

  /** Cierra con esfuerzo (1 a 10) y comentario. Desde ahí la sesión es inmutable. */
  async cerrar(alumnoId: string, sesionId: string, esfuerzo: number | undefined, comentario: string | undefined) {
    const errores = validarCierreSesion(esfuerzo);
    await this.abiertaDe(alumnoId, sesionId);
    if ((await this.series.countBy({ sesionId })) === 0) errores.push({ campo: 'sesion', mensaje: 'Registrá al menos una serie antes de cerrar.' });
    if (errores.length) throw new ErrorDominio(errores);
    await this.sesiones.update(
      { id: sesionId },
      { esfuerzoPercibido: esfuerzo!, comentarios: comentario?.trim().slice(0, 500) || null, fechaHoraFin: ahora() },
    );
    const sesion = (await this.lectura.sesion(sesionId))!;
    const logrosNuevos = await this.logros.sincronizar(alumnoId, sesionId);
    const logros = await this.logros.estadoDe(alumnoId);
    return { sesion, logrosNuevos, logros };
  }

  /** Descarta una sesión abierta (por ejemplo, si se salió sin anotar nada). */
  async descartar(alumnoId: string, sesionId: string): Promise<void> {
    await this.abiertaDe(alumnoId, sesionId);
    await this.db.transaction(async (m) => {
      await m.getRepository(SerieRegistradaEntidad).delete({ sesionId });
      await m.getRepository(SesionEntidad).delete({ id: sesionId });
    });
  }

  private async abiertaDe(alumnoId: string, sesionId: string): Promise<SesionEntidad> {
    const sesion = await this.sesiones.findOneBy({ id: sesionId });
    if (!sesion || sesion.alumnoId !== alumnoId) throw noEncontrado('La sesión');
    if (sesion.fechaHoraFin) throw error('sesion', 'La sesión ya está cerrada y no se puede modificar.');
    return sesion;
  }

  /** El ejercicio tiene que ser del día del plan que se está entrenando. */
  private async detalleDe(sesion: SesionEntidad, itemId: string): Promise<DetallePlanEntidad> {
    const detalle = await this.detalles.findOneBy({ id: itemId, diaPlanId: sesion.diaPlanId });
    if (!detalle) throw error('itemId', 'Ese ejercicio no es de esta sesión.');
    return detalle;
  }
}
