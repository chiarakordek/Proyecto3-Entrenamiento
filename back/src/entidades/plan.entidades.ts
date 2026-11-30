import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import type { EstadoPlan, NumeroDia } from '../dominio/tipos';
import { EjercicioEntidad } from './catalogo.entidades';
import { AlumnoEntidad, EntrenadorEntidad } from './personas.entidades';

/** DER: PlanEntrenamiento. Además del DER: `nombre` y `estado` (borrador, activo, finalizado). */
@Entity('plan_entrenamiento')
export class PlanEntrenamientoEntidad {
  @PrimaryColumn({ name: 'id_plan_entrenamiento', type: 'varchar', length: 40 })
  id: string;

  @Index()
  @Column({ name: 'id_entrenador', type: 'varchar', length: 40 })
  entrenadorId: string;

  @ManyToOne(() => EntrenadorEntidad, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_entrenador' })
  entrenador?: EntrenadorEntidad;

  @Index()
  @Column({ name: 'id_alumno', type: 'varchar', length: 40 })
  alumnoId: string;

  @ManyToOne(() => AlumnoEntidad, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_alumno' })
  alumno?: AlumnoEntidad;

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  @Column({ type: 'varchar', length: 12 })
  estado: EstadoPlan;

  @Column({ name: 'fecha_inicio', type: 'varchar', length: 10 })
  fechaInicio: string;

  @Column({ name: 'fecha_fin', type: 'varchar', length: 10 })
  fechaFin: string;

  @Column({ name: 'creado_en', type: 'varchar', length: 30 })
  creadoEn: string;
}

/** DER: DiaPlan. Cada plan tiene exactamente 3 (Día 1, 2 y 3). Además del DER: `titulo`. */
@Entity('dia_plan')
@Index(['planId', 'numeroDia'], { unique: true })
export class DiaPlanEntidad {
  @PrimaryColumn({ name: 'id_dia_plan', type: 'varchar', length: 50 })
  id: string;

  @Column({ name: 'id_plan_entrenamiento', type: 'varchar', length: 40 })
  planId: string;

  @ManyToOne(() => PlanEntrenamientoEntidad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_plan_entrenamiento' })
  plan?: PlanEntrenamientoEntidad;

  @Column({ name: 'numero_dia', type: 'int' })
  numeroDia: NumeroDia;

  @Column({ type: 'varchar', length: 80, nullable: true })
  titulo: string | null;
}

/**
 * DER: DetallePlan (ítem de ejercicio dentro de un día).
 * Correcciones: `orden` (cada día es una colección ordenada) y `repeticiones_max`
 * (el documento habla de "rango de repeticiones").
 */
@Entity('detalle_plan')
export class DetallePlanEntidad {
  @PrimaryColumn({ name: 'id_detalle_plan', type: 'varchar', length: 40 })
  id: string;

  @Index()
  @Column({ name: 'id_dia_plan', type: 'varchar', length: 50 })
  diaPlanId: string;

  @ManyToOne(() => DiaPlanEntidad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_dia_plan' })
  diaPlan?: DiaPlanEntidad;

  @Index()
  @Column({ name: 'id_ejercicio', type: 'varchar', length: 40 })
  ejercicioId: string;

  @ManyToOne(() => EjercicioEntidad, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_ejercicio' })
  ejercicio?: EjercicioEntidad;

  @Column({ type: 'int' })
  orden: number;

  @Column({ type: 'int' })
  series: number;

  @Column({ type: 'int', nullable: true })
  repeticiones: number | null;

  @Column({ name: 'repeticiones_max', type: 'int', nullable: true })
  repeticionesMax: number | null;

  @Column({ name: 'tiempo_seg', type: 'int', nullable: true })
  tiempoSeg: number | null;

  @Column({ name: 'descanso_seg', type: 'int' })
  descansoSeg: number;

  @Column({ name: 'peso_sugerido_kg', type: 'float', nullable: true })
  pesoSugeridoKg: number | null;

  @Column({ name: 'notas_tecnicas', type: 'varchar', length: 300, nullable: true })
  notasTecnicas: string | null;
}
