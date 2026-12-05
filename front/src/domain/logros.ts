/**
 * Los logros ya no se calculan acá: el back es la fuente de verdad y los entrega
 * en GET /api/datos dentro de cada alumno (`alumno.logros`) y en la respuesta de
 * cerrar sesión (`logrosNuevos`). Este archivo queda como fachada de compatibilidad
 * para los tipos; las definiciones y reglas viven en back/src/dominio/logros.ts.
 */

export type { DefinicionLogro, EstadoLogro, IconoLogro } from './tipos';
