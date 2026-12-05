import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { UsuarioToken } from '../auth/decoradores';
import { noEncontrado } from '../comun/errores';
import type { Alumno, Ejercicio, Entrenador, Plan, Sesion } from '../dominio/tipos';
import { AlumnoEntidad, EntrenadorEntidad } from '../entidades/personas.entidades';
import { aEntrenador } from '../lectura/ensamblador';
import { LecturaService } from '../lectura/lectura.service';
import { LogrosService } from '../logros/logros.service';

/** Lo que ve un usuario, en la misma forma que el almacén del front. */
export interface Datos {
  entrenadores: Entrenador[];
  alumnos: Alumno[];
  ejercicios: Ejercicio[];
  planes: Plan[];
  sesiones: Sesion[];
}

@Injectable()
export class DatosService {
  constructor(
    @InjectRepository(EntrenadorEntidad) private readonly entrenadores: Repository<EntrenadorEntidad>,
    @InjectRepository(AlumnoEntidad) private readonly alumnos: Repository<AlumnoEntidad>,
    private readonly lectura: LecturaService,
    private readonly logros: LogrosService,
  ) {}

  /**
   * Entrenador: él, sus alumnos, sus planes y las sesiones de sus alumnos.
   * Alumno: él, su entrenador (nombre), sus planes y sus sesiones.
   * Los dos ven el catálogo completo.
   */
  private async conLogros(alumnos: Alumno[]): Promise<Alumno[]> {
    return Promise.all(alumnos.map(async (a) => ({ ...a, logros: await this.logros.estadoDe(a.id) })));
  }

  async de(usuario: UsuarioToken): Promise<Datos> {
    const ejercicios = await this.lectura.catalogo();

    if (usuario.rol === 'ENTRENADOR') {
      const yo = await this.entrenadores.findOneBy({ id: usuario.id });
      if (!yo) throw noEncontrado('El usuario');
      const alumnos = await this.conLogros(await this.lectura.alumnosDonde({ entrenadorId: yo.id }));
      const ids = alumnos.map((a) => a.id);
      return {
        entrenadores: [aEntrenador(yo)],
        alumnos,
        ejercicios,
        planes: await this.lectura.planesDonde({ entrenadorId: yo.id }),
        sesiones: ids.length ? await this.lectura.sesionesDonde({ alumnoId: In(ids) }) : [],
      };
    }

    const yo = await this.alumnos.findOneBy({ id: usuario.id });
    if (!yo) throw noEncontrado('El usuario');
    const entrenador = yo.entrenadorId ? await this.entrenadores.findOneBy({ id: yo.entrenadorId }) : null;
    return {
      entrenadores: entrenador ? [aEntrenador(entrenador)] : [],
      alumnos: await this.conLogros([(await this.lectura.alumno(yo.id))!]),
      ejercicios,
      planes: await this.lectura.planesDonde({ alumnoId: yo.id }),
      sesiones: await this.lectura.sesionesDonde({ alumnoId: yo.id }),
    };
  }
}
