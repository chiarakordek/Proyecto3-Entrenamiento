import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash } from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { AuthService, RONDAS_BCRYPT } from '../auth/auth.service';
import { error, ErrorDominio, noEncontrado } from '../comun/errores';
import { ahora, nuevoId } from '../comun/util';
import { normalizarMeta, validarMeta } from '../dominio/reglas';
import type { Alumno, Objetivo } from '../dominio/tipos';
import { AlumnoEntidad, ObjetivoEntidad, RegistroPesoEntidad } from '../entidades/personas.entidades';
import { nombreCompleto, partirNombre } from '../lectura/ensamblador';
import { LecturaService } from '../lectura/lectura.service';
import type { AltaAlumnoDto, MetaDto } from './dto';

export type EstadoVinculo = 'SIN_ENTRENADOR' | 'TUYO' | 'OTRO';

@Injectable()
export class AlumnosService {
  constructor(
    @InjectRepository(AlumnoEntidad) private readonly alumnos: Repository<AlumnoEntidad>,
    private readonly auth: AuthService,
    private readonly lectura: LecturaService,
    private readonly db: DataSource,
  ) {}

  /** "Dar de alta" un alumno a cargo del entrenador, con una contraseña inicial. */
  async alta(entrenadorId: string, dto: AltaAlumnoDto): Promise<Alumno> {
    const email = dto.email.trim().toLowerCase();
    if (await this.auth.emailEnUso(email)) throw error('email', 'Ya hay una cuenta con ese email: vinculala en lugar de crearla.');
    const alumno = this.alumnos.create({
      id: nuevoId('alu'),
      ...partirNombre(dto.nombre),
      email,
      passwordHash: await hash(dto.password, RONDAS_BCRYPT),
      entrenadorId,
      fechaAlta: ahora(),
    });
    await this.alumnos.save(alumno);
    return (await this.lectura.alumno(alumno.id))!;
  }

  /** Para "vincular": muestra quién es y si ya tiene entrenador, sin revelar cuál. */
  async buscar(
    entrenadorId: string,
    email: string,
  ): Promise<{ id: string; nombre: string; email: string; estado: EstadoVinculo; objetivo?: Objetivo } | null> {
    const fila = await this.alumnos.findOneBy({ email: email.trim().toLowerCase() });
    if (!fila) return null;
    const completo = (await this.lectura.alumno(fila.id))!;
    const estado: EstadoVinculo = !fila.entrenadorId ? 'SIN_ENTRENADOR' : fila.entrenadorId === entrenadorId ? 'TUYO' : 'OTRO';
    return {
      id: fila.id,
      nombre: nombreCompleto(fila.nombre, fila.apellido),
      email: fila.email,
      estado,
      ...(completo.meta ? { objetivo: completo.meta.objetivo } : {}),
    };
  }

  /** "Vincular" un alumno que ya tiene cuenta y no tiene entrenador. */
  async vincular(entrenadorId: string, email: string): Promise<Alumno> {
    const fila = await this.alumnos.findOneBy({ email: email.trim().toLowerCase() });
    if (!fila) throw error('email', 'No hay ningún alumno con ese email.');
    if (fila.entrenadorId === entrenadorId) throw error('email', 'Ese alumno ya está en tu lista.');
    if (fila.entrenadorId) throw error('email', 'Ese alumno ya entrena con otro entrenador.');
    await this.alumnos.update({ id: fila.id }, { entrenadorId });
    return (await this.lectura.alumno(fila.id))!;
  }

  /**
   * Objetivo y peso del alumno: se guarda un nuevo Objetivo (queda el historial)
   * y el peso informado se suma a Registro_Peso.
   */
  async definirMeta(alumnoId: string, dto: MetaDto): Promise<Alumno> {
    const errores = validarMeta(dto);
    if (errores.length) throw new ErrorDominio(errores);
    if (!(await this.alumnos.exist({ where: { id: alumnoId } }))) throw noEncontrado('El alumno');
    const meta = normalizarMeta({ ...dto, definidaEn: ahora() });
    await this.db.transaction(async (m) => {
      await m.getRepository(ObjetivoEntidad).insert({
        id: nuevoId('obj'),
        alumnoId,
        objetivo: meta.objetivo,
        pesoActualKg: meta.pesoActualKg,
        pesoIdealKg: meta.pesoIdealKg ?? null,
        fechaDefinicion: meta.definidaEn,
      });
      await m.getRepository(RegistroPesoEntidad).insert({ id: nuevoId('peso'), alumnoId, fecha: meta.definidaEn, pesoKg: meta.pesoActualKg });
    });
    return (await this.lectura.alumno(alumnoId))!;
  }

  /** El entrenador solo puede operar sobre alumnos a su cargo. */
  async alumnoDe(entrenadorId: string, alumnoId: string): Promise<AlumnoEntidad> {
    const fila = await this.alumnos.findOneBy({ id: alumnoId });
    if (!fila || fila.entrenadorId !== entrenadorId) throw error('alumno', 'Ese alumno no está a tu cargo.');
    return fila;
  }
}
