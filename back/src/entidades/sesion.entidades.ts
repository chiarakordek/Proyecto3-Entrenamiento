import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { AlumnoEntidad } from './personas.entidades';
import { DetallePlanEntidad, DiaPlanEntidad } from './plan.entidades';

/** DER: Sesión. Cerrada (con fecha de fin) queda inmutable. */
@Entity('sesion')
export class SesionEntidad {
  @PrimaryColumn({ name: 'id_sesion', type: 'varchar', length: 40 })
  id: string;

  @Index()
  @Column({ name: 'id_alumno', type: 'varchar', length: 40 })
  alumnoId: string;

  @ManyToOne(() => AlumnoEntidad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_alumno' })
  alumno?: AlumnoEntidad;

  @Index()
  @Column({ name: 'id_dia_plan', type: 'varchar', length: 50 })
  diaPlanId: string;

  @ManyToOne(() => DiaPlanEntidad, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_dia_plan' })
  diaPlan?: DiaPlanEntidad;

  @Column({ name: 'fecha_hora_inicio', type: 'varchar', length: 30 })
  fechaHoraInicio: string;

  @Column({ name: 'fecha_hora_fin', type: 'varchar', length: 30, nullable: true })
  fechaHoraFin: string | null;

  @Column({ name: 'esfuerzo_percibido', type: 'int', nullable: true })
  esfuerzoPercibido: number | null;

  @Column({ type: 'text', nullable: true })
  comentarios: string | null;
}

/** DER: SerieRegistrada. Lo que el alumno hizo de verdad en cada serie de un ejercicio del plan. */
@Entity('serie_registrada')
@Index(['sesionId', 'detallePlanId', 'numeroSerie'], { unique: true })
export class SerieRegistradaEntidad {
  @PrimaryColumn({ name: 'id_serie', type: 'varchar', length: 40 })
  id: string;

  @Column({ name: 'id_sesion', type: 'varchar', length: 40 })
  sesionId: string;

  @ManyToOne(() => SesionEntidad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_sesion' })
  sesion?: SesionEntidad;

  @Index()
  @Column({ name: 'id_detalle_plan', type: 'varchar', length: 40 })
  detallePlanId: string;

  @ManyToOne(() => DetallePlanEntidad, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_detalle_plan' })
  detallePlan?: DetallePlanEntidad;

  @Column({ name: 'numero_serie', type: 'int' })
  numeroSerie: number;

  @Column({ name: 'peso_real_kg', type: 'float', nullable: true })
  pesoRealKg: number | null;

  @Column({ name: 'repeticiones_realizadas', type: 'int', nullable: true })
  repeticionesRealizadas: number | null;

  @Column({ name: 'tiempo_real_seg', type: 'int', nullable: true })
  tiempoRealSeg: number | null;
}
