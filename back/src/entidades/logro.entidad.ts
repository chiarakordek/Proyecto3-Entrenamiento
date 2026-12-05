import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Column } from 'typeorm';
import { AlumnoEntidad } from './personas.entidades';
import { SesionEntidad } from './sesion.entidades';

/** Logro obtenido por un alumno. Se calcula en el back al cerrar una sesión y se persiste como auditoría. */
@Entity('logro_obtenido')
@Index(['alumnoId', 'logroId'], { unique: true })
export class LogroObtenidoEntidad {
  @PrimaryColumn({ name: 'id_logro_obtenido', type: 'varchar', length: 60 })
  id: string;

  @Index()
  @Column({ name: 'id_alumno', type: 'varchar', length: 40 })
  alumnoId: string;

  @ManyToOne(() => AlumnoEntidad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_alumno' })
  alumno?: AlumnoEntidad;

  @Column({ name: 'logro_id', type: 'varchar', length: 40 })
  logroId: string;

  @Column({ name: 'ganado_en', type: 'varchar', length: 30 })
  ganadoEn: string;

  @Column({ name: 'id_sesion', type: 'varchar', length: 40, nullable: true })
  sesionId: string | null;

  @ManyToOne(() => SesionEntidad, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'id_sesion' })
  sesion?: SesionEntidad | null;
}
