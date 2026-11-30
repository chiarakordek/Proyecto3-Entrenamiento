import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import type { GrupoMuscular, Medicion, TipoEjercicio } from '../dominio/tipos';

/** DER: TipoEjercicio. Tren superior, tren inferior, zona media y cardio. */
@Entity('tipo_ejercicio')
export class TipoEjercicioEntidad {
  /** Código estable (TREN_SUPERIOR, ...) usado como clave. */
  @PrimaryColumn({ name: 'id_tipo_ejercicio', type: 'varchar', length: 20 })
  id: TipoEjercicio;

  @Column({ type: 'varchar', length: 40 })
  nombre: string;
}

/** DER: GrupoMuscular, cada uno de un tipo de ejercicio. */
@Entity('grupo_muscular')
export class GrupoMuscularEntidad {
  @PrimaryColumn({ name: 'id_grupo_muscular', type: 'varchar', length: 30 })
  id: GrupoMuscular;

  @Column({ name: 'id_tipo_ejercicio', type: 'varchar', length: 20 })
  tipoEjercicioId: TipoEjercicio;

  @ManyToOne(() => TipoEjercicioEntidad, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_tipo_ejercicio' })
  tipoEjercicio?: TipoEjercicioEntidad;

  @Column({ type: 'varchar', length: 60 })
  nombre: string;
}

/**
 * DER: Ejercicio. Corrección al DER: se agrega `nombre` (el documento lo pide),
 * `medicion` (repeticiones o tiempo), `equipo` y `video_url`.
 */
@Entity('ejercicio')
export class EjercicioEntidad {
  @PrimaryColumn({ name: 'id_ejercicio', type: 'varchar', length: 40 })
  id: string;

  @Column({ type: 'varchar', length: 120, unique: true })
  nombre: string;

  @Column({ name: 'descripcion_tecnica', type: 'text' })
  descripcionTecnica: string;

  @Column({ name: 'id_grupo_muscular', type: 'varchar', length: 30 })
  grupoMuscularId: GrupoMuscular;

  @ManyToOne(() => GrupoMuscularEntidad, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'id_grupo_muscular' })
  grupoMuscular?: GrupoMuscularEntidad;

  @Column({ type: 'varchar', length: 15 })
  medicion: Medicion;

  @Column({ type: 'varchar', length: 80, nullable: true })
  equipo: string | null;

  @Column({ name: 'video_url', type: 'varchar', length: 500, nullable: true })
  videoUrl: string | null;
}
