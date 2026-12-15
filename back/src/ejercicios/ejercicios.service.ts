import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { error, ErrorDominio, noEncontrado } from '../comun/errores';
import { nuevoId } from '../comun/util';
import type { ErrorRegla } from '../dominio/reglas';
import type { Ejercicio } from '../dominio/tipos';
import { EjercicioEntidad, GrupoMuscularEntidad } from '../entidades/catalogo.entidades';
import { AlumnoEntidad } from '../entidades/personas.entidades';
import { DetallePlanEntidad, DiaPlanEntidad, PlanEntrenamientoEntidad } from '../entidades/plan.entidades';
import { aEjercicio } from '../lectura/ensamblador';
import { LecturaService } from '../lectura/lectura.service';
import type { EjercicioDto } from './dto';

@Injectable()
export class EjerciciosService {
  constructor(
    @InjectRepository(EjercicioEntidad) private readonly ejercicios: Repository<EjercicioEntidad>,
    @InjectRepository(GrupoMuscularEntidad) private readonly grupos: Repository<GrupoMuscularEntidad>,
    @InjectRepository(DetallePlanEntidad) private readonly detalles: Repository<DetallePlanEntidad>,
    @InjectRepository(DiaPlanEntidad) private readonly dias: Repository<DiaPlanEntidad>,
    @InjectRepository(PlanEntrenamientoEntidad) private readonly planes: Repository<PlanEntrenamientoEntidad>,
    @InjectRepository(AlumnoEntidad) private readonly alumnos: Repository<AlumnoEntidad>,
    private readonly lectura: LecturaService,
  ) {}

  listar(): Promise<Ejercicio[]> {
    return this.lectura.catalogo();
  }

  /** Alta (sin id) o modificación (con id). El tipo sale del grupo muscular (FK). */
  async guardar(dto: EjercicioDto, id?: string): Promise<Ejercicio> {
    const nombre = dto.nombre.trim();
    const errores: ErrorRegla[] = [];
    if (nombre.length < 3) errores.push({ campo: 'nombre', mensaje: 'El nombre tiene que tener al menos 3 letras.' });
    if (dto.descripcion.trim().length < 10) errores.push({ campo: 'descripcion', mensaje: 'Describí la técnica en al menos una oración.' });
    if (!(await this.grupos.exist({ where: { id: dto.grupo } }))) errores.push({ campo: 'grupo', mensaje: 'Elegí un grupo muscular de la clasificación.' });
    if (dto.videoUrl && !/^https?:\/\/\S+\.\S+/.test(dto.videoUrl.trim())) {
      errores.push({ campo: 'videoUrl', mensaje: 'El link del video tiene que empezar con http:// o https://.' });
    }
    const repetido = await this.ejercicios
      .createQueryBuilder('e')
      .where('LOWER(e.nombre) = :n', { n: nombre.toLowerCase() })
      .andWhere(id ? 'e.id <> :id' : '1=1', { id })
      .getOne();
    if (repetido) errores.push({ campo: 'nombre', mensaje: 'Ya existe un ejercicio con ese nombre.' });
    if (errores.length) throw new ErrorDominio(errores);

    if (id) {
      const anterior = await this.ejercicios.findOneBy({ id });
      if (!anterior) throw noEncontrado('El ejercicio');
      if (anterior.medicion !== dto.medicion && (await this.detalles.findOneBy({ ejercicioId: id }))) {
        throw error('medicion', 'Ese ejercicio está en un plan: no se puede cambiar cómo se mide.');
      }
    }
    const entidad = this.ejercicios.create({
      id: id ?? nuevoId('ej'),
      nombre,
      descripcionTecnica: dto.descripcion.trim(),
      grupoMuscularId: dto.grupo,
      medicion: dto.medicion,
      equipo: dto.equipo?.trim() || null,
      videoUrl: dto.videoUrl?.trim() || null,
    });
    await this.ejercicios.save(entidad);
    return aEjercicio(entidad);
  }

  /** Baja (PPT: "alta-baja-modificación"). Solo si ningún plan lo usa (y por lo tanto ninguna serie registrada). */
  async eliminar(id: string): Promise<void> {
    if (!(await this.ejercicios.exist({ where: { id } }))) throw noEncontrado('El ejercicio');
    const uso = await this.detalles.findOneBy({ ejercicioId: id });
    if (uso) {
      const dia = await this.dias.findOneBy({ id: uso.diaPlanId });
      const plan = dia ? await this.planes.findOneBy({ id: dia.planId }) : null;
      const alumno = plan ? await this.alumnos.findOneBy({ id: plan.alumnoId }) : null;
      throw error(
        'ejercicio',
        `Está en el plan "${plan?.nombre ?? ''}"${alumno ? ` de ${alumno.nombre} ${alumno.apellido}` : ''}. Sacalo del plan antes de borrarlo.`,
      );
    }
    await this.ejercicios.delete({ id });
  }
}
