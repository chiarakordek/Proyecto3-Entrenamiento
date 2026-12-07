import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { createConnection } from 'mysql2/promise';
import { EjercicioEntidad, GrupoMuscularEntidad, TipoEjercicioEntidad } from '../entidades/catalogo.entidades';
import { AlumnoEntidad, EntrenadorEntidad, ObjetivoEntidad, RegistroPesoEntidad } from '../entidades/personas.entidades';
import { DetallePlanEntidad, DiaPlanEntidad, PlanEntrenamientoEntidad } from '../entidades/plan.entidades';
import { SerieRegistradaEntidad, SesionEntidad } from '../entidades/sesion.entidades';
import { LogroObtenidoEntidad } from '../entidades/logro.entidad';

/** Las 12 tablas del DER más logro_obtenido (auditoría de logros). Ver docs/DER.md. */
export const ENTIDADES = [
  TipoEjercicioEntidad,
  GrupoMuscularEntidad,
  EjercicioEntidad,
  EntrenadorEntidad,
  AlumnoEntidad,
  ObjetivoEntidad,
  RegistroPesoEntidad,
  PlanEntrenamientoEntidad,
  DiaPlanEntidad,
  DetallePlanEntidad,
  SesionEntidad,
  SerieRegistradaEntidad,
  LogroObtenidoEntidad,
];

const env = (clave: string, defecto = '') => process.env[clave] ?? defecto;

/** DB_SSL=true: conexión cifrada, la exigen las bases en la nube (por ejemplo TiDB Cloud). En XAMPP no hace falta. */
const ssl = () => (env('DB_SSL', 'false') === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined);

/**
 * mysql: el MySQL configurado en .env.
 * sqljs: base en memoria (se pierde al cerrar). Sirve para los tests y para probar sin MySQL.
 */
export function opcionesTypeOrm(): TypeOrmModuleOptions {
  if (env('DB_TIPO', 'mysql') === 'sqljs') {
    return { type: 'sqljs', entities: ENTIDADES, synchronize: true, autoSave: false, logging: false };
  }
  return {
    type: 'mysql',
    host: env('DB_HOST', 'localhost'),
    port: Number(env('DB_PORT', '3306')),
    username: env('DB_USERNAME', 'root'),
    password: env('DB_PASSWORD'),
    database: env('DB_DATABASE', 'proyecto3_entrenamiento'),
    charset: 'utf8mb4',
    ssl: ssl(),
    entities: ENTIDADES,
    synchronize: env('DB_SYNC', 'true') !== 'false',
    logging: false,
  };
}

/** Crea la base en MySQL si todavía no existe, así alcanza con completar el usuario y la contraseña. */
export async function prepararBase(): Promise<void> {
  if (env('DB_TIPO', 'mysql') !== 'mysql') return;
  const nombre = env('DB_DATABASE', 'proyecto3_entrenamiento');
  if (!/^[A-Za-z0-9_]+$/.test(nombre)) {
    throw new Error('DB_DATABASE solo puede tener letras, números y guion bajo.');
  }
  const conexion = await createConnection({
    host: env('DB_HOST', 'localhost'),
    port: Number(env('DB_PORT', '3306')),
    user: env('DB_USERNAME', 'root'),
    password: env('DB_PASSWORD'),
    ssl: ssl(),
  });
  try {
    await conexion.query(`CREATE DATABASE IF NOT EXISTS \`${nombre}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await conexion.end();
  }
}
