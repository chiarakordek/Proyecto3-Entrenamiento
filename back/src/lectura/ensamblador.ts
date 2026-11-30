import { tipoDeGrupo } from '../dominio/clasificacion';
import type { Alumno, DiaPlan, Ejercicio, Entrenador, ItemPlan, NumeroDia, Plan, SerieRegistrada, Sesion } from '../dominio/tipos';
import { sinNulos } from '../comun/util';
import type { EjercicioEntidad } from '../entidades/catalogo.entidades';
import type { AlumnoEntidad, EntrenadorEntidad, ObjetivoEntidad, RegistroPesoEntidad } from '../entidades/personas.entidades';
import type { DetallePlanEntidad, DiaPlanEntidad, PlanEntrenamientoEntidad } from '../entidades/plan.entidades';
import type { SerieRegistradaEntidad, SesionEntidad } from '../entidades/sesion.entidades';

/**
 * De las tablas del DER a la forma que usa el front (la misma que devolvía la API antes),
 * así el cambio de esquema no toca al front.
 */

export const nombreCompleto = (nombre: string, apellido: string) => `${nombre} ${apellido}`.trim();

/** El front pide "Nombre y apellido" en un solo campo: la primera palabra es el nombre. */
export function partirNombre(completo: string): { nombre: string; apellido: string } {
  const [nombre, ...resto] = completo.trim().split(/\s+/);
  return { nombre: nombre ?? '', apellido: resto.join(' ') };
}

const porFecha = <T>(clave: (x: T) => string) => (a: T, b: T) => (clave(a) < clave(b) ? -1 : 1);

export function aEntrenador(e: EntrenadorEntidad): Entrenador {
  return { id: e.id, nombre: nombreCompleto(e.nombre, e.apellido), email: e.email, rol: 'ENTRENADOR' };
}

export function aAlumno(a: AlumnoEntidad, objetivos: ObjetivoEntidad[], pesos: RegistroPesoEntidad[]): Alumno {
  const vigente = [...objetivos].sort(porFecha((o) => o.fechaDefinicion)).at(-1);
  return sinNulos({
    id: a.id,
    nombre: nombreCompleto(a.nombre, a.apellido),
    email: a.email,
    rol: 'ALUMNO' as const,
    entrenadorId: a.entrenadorId,
    altaEn: a.fechaAlta,
    meta: vigente
      ? sinNulos({
          objetivo: vigente.objetivo,
          pesoActualKg: vigente.pesoActualKg,
          pesoIdealKg: vigente.pesoIdealKg,
          definidaEn: vigente.fechaDefinicion,
        })
      : null,
    pesos: pesos.length ? [...pesos].sort(porFecha((p) => p.fecha)).map((p) => ({ fecha: p.fecha, kg: p.pesoKg })) : null,
  }) as Alumno;
}

export function aEjercicio(e: EjercicioEntidad): Ejercicio {
  return sinNulos({
    id: e.id,
    nombre: e.nombre,
    descripcion: e.descripcionTecnica,
    grupo: e.grupoMuscularId,
    tipo: tipoDeGrupo(e.grupoMuscularId),
    medicion: e.medicion,
    equipo: e.equipo,
    videoUrl: e.videoUrl,
  }) as Ejercicio;
}

export function aItem(d: DetallePlanEntidad): ItemPlan {
  return sinNulos({
    id: d.id,
    ejercicioId: d.ejercicioId,
    series: d.series,
    repeticiones: d.repeticiones,
    repeticionesMax: d.repeticionesMax,
    tiempoSeg: d.tiempoSeg,
    descansoSeg: d.descansoSeg,
    cargaKg: d.pesoSugeridoKg,
    notas: d.notasTecnicas,
  }) as ItemPlan;
}

export function aPlan(p: PlanEntrenamientoEntidad, dias: DiaPlanEntidad[], detalles: DetallePlanEntidad[]): Plan {
  const deEste = dias.filter((d) => d.planId === p.id).sort((a, b) => a.numeroDia - b.numeroDia);
  const armados = ([1, 2, 3] as NumeroDia[]).map((n): DiaPlan => {
    const dia = deEste.find((d) => d.numeroDia === n);
    const items = dia ? detalles.filter((x) => x.diaPlanId === dia.id).sort((a, b) => a.orden - b.orden).map(aItem) : [];
    return sinNulos({ numero: n, titulo: dia?.titulo ?? null, items }) as DiaPlan;
  }) as Plan['dias'];
  return {
    id: p.id,
    nombre: p.nombre,
    entrenadorId: p.entrenadorId,
    alumnoId: p.alumnoId,
    dias: armados,
    vigenciaDesde: p.fechaInicio,
    vigenciaHasta: p.fechaFin,
    estado: p.estado,
    creadoEn: p.creadoEn,
  };
}

export function aSerie(s: SerieRegistradaEntidad): SerieRegistrada {
  return sinNulos({ numero: s.numeroSerie, pesoKg: s.pesoRealKg, repeticiones: s.repeticionesRealizadas, tiempoSeg: s.tiempoRealSeg }) as SerieRegistrada;
}

/** Una sesión lista para el front: todos los ejercicios del día (en orden), cada uno con sus series. */
export function aSesion(s: SesionEntidad, dia: DiaPlanEntidad, detallesDelDia: DetallePlanEntidad[], series: SerieRegistradaEntidad[]): Sesion {
  const propias = series.filter((x) => x.sesionId === s.id);
  return sinNulos({
    id: s.id,
    alumnoId: s.alumnoId,
    planId: dia.planId,
    dia: dia.numeroDia,
    iniciadaEn: s.fechaHoraInicio,
    cerradaEn: s.fechaHoraFin,
    ejercicios: [...detallesDelDia]
      .sort((a, b) => a.orden - b.orden)
      .map((d) => ({
        itemId: d.id,
        ejercicioId: d.ejercicioId,
        series: propias.filter((x) => x.detallePlanId === d.id).sort((a, b) => a.numeroSerie - b.numeroSerie).map(aSerie),
      })),
    esfuerzo: s.esfuerzoPercibido,
    comentario: s.comentarios,
  }) as Sesion;
}
