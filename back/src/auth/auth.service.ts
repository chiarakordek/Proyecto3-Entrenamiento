import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { Repository } from 'typeorm';
import { error, noEncontrado } from '../comun/errores';
import { ahora, nuevoId } from '../comun/util';
import type { Alumno, Entrenador, Rol } from '../dominio/tipos';
import { AlumnoEntidad, EntrenadorEntidad } from '../entidades/personas.entidades';
import { aEntrenador, partirNombre } from '../lectura/ensamblador';
import { LecturaService } from '../lectura/lectura.service';
import type { LoginDto, RegistroDto } from './dto';

export interface Sesion {
  token: string;
  usuario: Alumno | Entrenador;
}

export const RONDAS_BCRYPT = 10;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(EntrenadorEntidad) private readonly entrenadores: Repository<EntrenadorEntidad>,
    @InjectRepository(AlumnoEntidad) private readonly alumnos: Repository<AlumnoEntidad>,
    private readonly lectura: LecturaService,
    private readonly jwt: JwtService,
  ) {}

  /** El email es único entre entrenadores y alumnos. */
  async emailEnUso(email: string): Promise<boolean> {
    return (await this.entrenadores.exist({ where: { email } })) || (await this.alumnos.exist({ where: { email } }));
  }

  async login({ email, password }: LoginDto): Promise<Sesion> {
    const limpio = email.trim().toLowerCase();
    const entrenador = await this.entrenadores
      .createQueryBuilder('e')
      .addSelect('e.passwordHash')
      .where('e.email = :email', { email: limpio })
      .getOne();
    const alumno = entrenador
      ? null
      : await this.alumnos.createQueryBuilder('a').addSelect('a.passwordHash').where('a.email = :email', { email: limpio }).getOne();
    const cuenta = entrenador ?? alumno;
    // Mismo mensaje si no existe o si la contraseña no coincide: no revela qué emails tienen cuenta.
    if (!cuenta || !(await compare(password, cuenta.passwordHash))) {
      throw new UnauthorizedException({ mensaje: 'El email o la contraseña no son correctos.' });
    }
    return this.emitir(cuenta.id, entrenador ? 'ENTRENADOR' : 'ALUMNO');
  }

  async registro(dto: RegistroDto): Promise<Sesion> {
    const email = dto.email.trim().toLowerCase();
    if (await this.emailEnUso(email)) throw error('email', 'Ya hay una cuenta con ese email. Iniciá sesión.');
    const alumno = this.alumnos.create({
      id: nuevoId('alu'),
      ...partirNombre(dto.nombre),
      email,
      passwordHash: await hash(dto.password, RONDAS_BCRYPT),
      entrenadorId: null,
      fechaAlta: ahora(),
    });
    await this.alumnos.save(alumno);
    return this.emitir(alumno.id, 'ALUMNO');
  }

  async yo(id: string, rol: Rol): Promise<Alumno | Entrenador> {
    if (rol === 'ENTRENADOR') {
      const e = await this.entrenadores.findOneBy({ id });
      if (!e) throw noEncontrado('El usuario');
      return aEntrenador(e);
    }
    const a = await this.lectura.alumno(id);
    if (!a) throw noEncontrado('El usuario');
    return a;
  }

  private async emitir(id: string, rol: Rol): Promise<Sesion> {
    const token = await this.jwt.signAsync({ sub: id, rol });
    return { token, usuario: await this.yo(id, rol) };
  }
}
