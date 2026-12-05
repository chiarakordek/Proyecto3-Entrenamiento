import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nuevoId } from '../comun/util';
import { calcularLogros, type DefinicionLogro, type EstadoLogro } from '../dominio/logros';
import { AlumnoEntidad } from '../entidades/personas.entidades';
import { LogroObtenidoEntidad } from '../entidades/logro.entidad';
import { LecturaService } from '../lectura/lectura.service';

/**
 * Dueño de los logros: calcula el estado a partir de las sesiones del back y
 * persiste los que se ganan en logro_obtenido (fecha y sesión disparadora).
 */
@Injectable()
export class LogrosService {
  constructor(
    @InjectRepository(LogroObtenidoEntidad) private readonly obtenidos: Repository<LogroObtenidoEntidad>,
    @InjectRepository(AlumnoEntidad) private readonly alumnos: Repository<AlumnoEntidad>,
    private readonly lectura: LecturaService,
  ) {}

  /** Estado para mostrar: progreso derivado + fecha ganada tomada de la tabla. */
  async estadoDe(alumnoId: string): Promise<EstadoLogro[]> {
    const [sesiones, filas] = await Promise.all([
      this.lectura.sesionesDonde({ alumnoId }),
      this.obtenidos.find({ where: { alumnoId } }),
    ]);
    const fechas = new Map(filas.map((f) => [f.logroId, f.ganadoEn]));
    return calcularLogros(sesiones).map((e) => ({ ...e, ganadoEn: fechas.get(e.definicion.id) ?? e.ganadoEn }));
  }

  /** Persiste los logros recién ganados y devuelve sus definiciones (para el festejo). */
  async sincronizar(alumnoId: string, sesionDisparadoraId?: string): Promise<DefinicionLogro[]> {
    const sesiones = await this.lectura.sesionesDonde({ alumnoId });
    const yaObtenidos = new Set((await this.obtenidos.find({ where: { alumnoId } })).map((f) => f.logroId));
    const nuevos: DefinicionLogro[] = [];

    for (const e of calcularLogros(sesiones)) {
      if (!e.ganadoEn || yaObtenidos.has(e.definicion.id)) continue;
      const sesion =
        sesiones.find((s) => s.id === sesionDisparadoraId && s.cerradaEn === e.ganadoEn) ??
        sesiones.find((s) => s.cerradaEn === e.ganadoEn);
      await this.obtenidos.insert({
        id: nuevoId('logro'),
        alumnoId,
        logroId: e.definicion.id,
        ganadoEn: e.ganadoEn,
        sesionId: sesion?.id ?? null,
      });
      nuevos.push(e.definicion);
    }
    return nuevos;
  }

  /** Backfill al arrancar: alumnos que ya tenían historial antes de existir la tabla. */
  async sincronizarTodos(): Promise<number> {
    const alumnos = await this.alumnos.find({ select: { id: true } });
    let cantidad = 0;
    for (const a of alumnos) cantidad += (await this.sincronizar(a.id)).length;
    return cantidad;
  }
}
