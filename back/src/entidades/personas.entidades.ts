import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import type { Objetivo } from '../dominio/tipos';

/** DER: Entrenador. Corrección: se agrega `password_hash` para el login. */
@Entity('entrenador')
export class EntrenadorEntidad {
  @PrimaryColumn({ name: 'id_entrenador', type: 'varchar', length: 40 })
  id: string;

  @Column({ type: 'varchar', length: 60 })
  nombre: string;

  @Column({ type: 'varchar', length: 60 })
  apellido: string;

  @Column({ type: 'varchar', length: 160, unique: true })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 100, select: false })
  passwordHash: string;

  @Column({ name: 'fecha_alta', type: 'varchar', length: 30 })
  fechaAlta: string;
}

/** DER: Alumno. Corrección: `password_hash`. El entrenador es opcional hasta que lo vinculan. */
@Entity('alumno')
export class AlumnoEntidad {
  @PrimaryColumn({ name: 'id_alumno', type: 'varchar', length: 40 })
  id: string;

  @Index()
  @Column({ name: 'id_entrenador', type: 'varchar', length: 40, nullable: true })
  entrenadorId: string | null;

  @ManyToOne(() => EntrenadorEntidad, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'id_entrenador' })
  entrenador?: EntrenadorEntidad | null;

  @Column({ type: 'varchar', length: 60 })
  nombre: string;

  @Column({ type: 'varchar', length: 60 })
  apellido: string;

  @Column({ type: 'varchar', length: 160, unique: true })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 100, select: false })
  passwordHash: string;

  @Column({ name: 'fecha_alta', type: 'varchar', length: 30 })
  fechaAlta: string;
}

/**
 * DER: Objetivo (1 alumno, N objetivos: queda el historial; el vigente es el último).
 * Corrección: en el DER tenía nombre/apellido/email/fecha_alta (copiados de Alumno);
 * según el documento guarda el objetivo, el peso actual y el peso ideal (solo para bajar de peso).
 */
@Entity('objetivo')
export class ObjetivoEntidad {
  @PrimaryColumn({ name: 'id_objetivo', type: 'varchar', length: 40 })
  id: string;

  @Index()
  @Column({ name: 'id_alumno', type: 'varchar', length: 40 })
  alumnoId: string;

  @ManyToOne(() => AlumnoEntidad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_alumno' })
  alumno?: AlumnoEntidad;

  @Column({ type: 'varchar', length: 20 })
  objetivo: Objetivo;

  @Column({ name: 'peso_actual_kg', type: 'float' })
  pesoActualKg: number;

  @Column({ name: 'peso_ideal_kg', type: 'float', nullable: true })
  pesoIdealKg: number | null;

  @Column({ name: 'fecha_definicion', type: 'varchar', length: 30 })
  fechaDefinicion: string;
}

/** DER: Registro_Peso. Historial del peso corporal para ver la evolución. */
@Entity('registro_peso')
export class RegistroPesoEntidad {
  @PrimaryColumn({ name: 'id_registro_peso', type: 'varchar', length: 40 })
  id: string;

  @Index()
  @Column({ name: 'id_alumno', type: 'varchar', length: 40 })
  alumnoId: string;

  @ManyToOne(() => AlumnoEntidad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_alumno' })
  alumno?: AlumnoEntidad;

  @Column({ type: 'varchar', length: 30 })
  fecha: string;

  @Column({ name: 'peso_kg', type: 'float' })
  pesoKg: number;
}
