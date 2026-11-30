import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, type FindOptionsWhere } from 'typeorm';
import type { Alumno, Ejercicio, Plan, Sesion } from '../dominio/tipos';
import { EjercicioEntidad } from '../entidades/catalogo.entidades';
import { AlumnoEntidad, ObjetivoEntidad, RegistroPesoEntidad } from '../entidades/personas.entidades';
import { DetallePlanEntidad, DiaPlanEntidad, PlanEntrenamientoEntidad } from '../entidades/plan.entidades';
import { SerieRegistradaEntidad, SesionEntidad } from '../entidades/sesion.entidades';
import { aAlumno, aEjercicio, aPlan, aSesion } from './ensamblador';

/** Consultas de lectura que juntan las tablas del DER y devuelven objetos completos. */
@Injectable()
export class LecturaService {
  constructor(
    @InjectRepository(AlumnoEntidad) private readonly alumnos: Repository<AlumnoEntidad>,
    @InjectRepository(ObjetivoEntidad) private readonly objetivos: Repository<ObjetivoEntidad>,
    @InjectRepository(RegistroPesoEntidad) private readonly pesos: Repository<RegistroPesoEntidad>,
    @InjectRepository(EjercicioEntidad) private readonly ejercicios: Repository<EjercicioEntidad>,
    @InjectRepository(PlanEntrenamientoEntidad) private readonly planes: Repository<PlanEntrenamientoEntidad>,
    @InjectRepository(DiaPlanEntidad) private readonly dias: Repository<DiaPlanEntidad>,
    @InjectRepository(DetallePlanEntidad) private readonly detalles: Repository<DetallePlanEntidad>,
    @InjectRepository(SesionEntidad) private readonly sesiones: Repository<SesionEntidad>,
    @InjectRepository(SerieRegistradaEntidad) private readonly series: Repository<SerieRegistradaEntidad>,
  ) {}

  async alumnosDonde(where: FindOptionsWhere<AlumnoEntidad>): Promise<Alumno[]> {
    const filas = await this.alumnos.find({ where, order: { nombre: 'ASC', apellido: 'ASC' } });
    if (!filas.length) return [];
    const ids = filas.map((a) => a.id);
    const [objetivos, pesos] = await Promise.all([
      this.objetivos.find({ where: { alumnoId: In(ids) } }),
      this.pesos.find({ where: { alumnoId: In(ids) } }),
    ]);
    return filas.map((a) => aAlumno(a, objetivos.filter((o) => o.alumnoId === a.id), pesos.filter((p) => p.alumnoId === a.id)));
  }

  async alumno(id: string): Promise<Alumno | undefined> {
    return (await this.alumnosDonde({ id }))[0];
  }

  async catalogo(): Promise<Ejercicio[]> {
    return (await this.ejercicios.find({ order: { nombre: 'ASC' } })).map(aEjercicio);
  }

  async planesDonde(where: FindOptionsWhere<PlanEntrenamientoEntidad>): Promise<Plan[]> {
    const filas = await this.planes.find({ where, order: { creadoEn: 'ASC' } });
    if (!filas.length) return [];
    const dias = await this.dias.find({ where: { planId: In(filas.map((p) => p.id)) } });
    const detalles = dias.length ? await this.detalles.find({ where: { diaPlanId: In(dias.map((d) => d.id)) } }) : [];
    return filas.map((p) => aPlan(p, dias, detalles));
  }

  async sesionesDonde(where: FindOptionsWhere<SesionEntidad>): Promise<Sesion[]> {
    const filas = await this.sesiones.find({ where, order: { fechaHoraInicio: 'ASC' } });
    return this.armarSesiones(filas);
  }

  async sesion(id: string): Promise<Sesion | undefined> {
    return (await this.sesionesDonde({ id }))[0];
  }

  private async armarSesiones(filas: SesionEntidad[]): Promise<Sesion[]> {
    if (!filas.length) return [];
    const dias = await this.dias.find({ where: { id: In([...new Set(filas.map((s) => s.diaPlanId))]) } });
    const [detalles, series] = await Promise.all([
      this.detalles.find({ where: { diaPlanId: In(dias.map((d) => d.id)) } }),
      this.series.find({ where: { sesionId: In(filas.map((s) => s.id)) } }),
    ]);
    return filas.map((s) => {
      const dia = dias.find((d) => d.id === s.diaPlanId)!;
      return aSesion(s, dia, detalles.filter((x) => x.diaPlanId === dia.id), series);
    });
  }
}
