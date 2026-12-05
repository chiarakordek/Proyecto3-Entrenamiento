// Reglas de los logros: el back es la fuente de verdad, así que la semántica
// (cuándo se gana cada uno y cómo se calcula el progreso) se prueba acá.
import { calcularLogros, LOGROS, logrosNuevos } from './logros';
import type { NumeroDia, Sesion } from './tipos';

let n = 0;

/** Sesión cerrada mínima: un ejercicio, las series con los pesos indicados y 10 repeticiones. */
function sesion(dia: number, pesos: number[], fecha: string, extra: Partial<Sesion> = {}): Sesion {
  n++;
  return {
    id: `s${n}`,
    alumnoId: 'a',
    planId: 'p',
    dia: dia as NumeroDia,
    iniciadaEn: fecha,
    cerradaEn: fecha,
    ejercicios: [{ itemId: 'i', ejercicioId: 'ej', series: pesos.map((p, i) => ({ numero: i + 1, pesoKg: p, repeticiones: 10 })) }],
    esfuerzo: 6,
    ...extra,
  };
}

const estado = (sesiones: Sesion[], id: string) => calcularLogros(sesiones).find((l) => l.definicion.id === id)!;

describe('definición de logros', () => {
  it('tiene los 12 logros con id único y meta positiva', () => {
    expect(LOGROS).toHaveLength(12);
    expect(new Set(LOGROS.map((l) => l.id)).size).toBe(12);
    for (const l of LOGROS) {
      expect(l.meta).toBeGreaterThan(0);
      expect(l.titulo.trim()).not.toBe('');
      expect(l.comoSeGana.trim()).not.toBe('');
    }
  });

  it('devuelve siempre los 12, ganados o no', () => {
    expect(calcularLogros([])).toHaveLength(12);
    expect(calcularLogros([]).every((l) => l.ganadoEn === undefined && l.progreso === 0)).toBe(true);
  });
});

describe('sesiones y constancia', () => {
  it('primera sesión y progreso de constancia', () => {
    const s = [sesion(1, [20], '2026-03-01T10:00:00Z')];
    expect(estado(s, 'primera-sesion').ganadoEn).toBe('2026-03-01T10:00:00Z');
    expect(estado(s, 'diez-sesiones')).toMatchObject({ ganadoEn: undefined, progreso: 1 });
    expect(estado(s, 'veinticinco-sesiones')).toMatchObject({ ganadoEn: undefined, progreso: 1 });
  });

  it('los tres días del plan y la semana perfecta', () => {
    const s = [
      sesion(1, [20], '2026-03-01T10:00:00Z'),
      sesion(2, [20], '2026-03-03T10:00:00Z'),
      sesion(3, [20], '2026-03-05T10:00:00Z'),
    ];
    expect(estado(s, 'plan-completo').ganadoEn).toBe('2026-03-05T10:00:00Z');
    expect(estado(s, 'semana-perfecta').ganadoEn).toBe('2026-03-05T10:00:00Z');
  });

  it('los tres días se cuentan dentro del mismo plan', () => {
    const s = [
      sesion(1, [20], '2026-03-01T10:00:00Z', { planId: 'p1' }),
      sesion(2, [20], '2026-03-02T10:00:00Z', { planId: 'p2' }),
      sesion(3, [20], '2026-03-03T10:00:00Z', { planId: 'p3' }),
    ];
    expect(estado(s, 'plan-completo')).toMatchObject({ ganadoEn: undefined, progreso: 1 });
  });

  it('no hay semana perfecta si las sesiones están separadas', () => {
    const s = [
      sesion(1, [20], '2026-03-01T10:00:00Z'),
      sesion(2, [20], '2026-03-09T10:00:00Z'),
      sesion(3, [20], '2026-03-17T10:00:00Z'),
    ];
    expect(estado(s, 'semana-perfecta').ganadoEn).toBeUndefined();
  });

  it('ignora las sesiones abiertas', () => {
    const abierta = sesion(1, [100], '2026-03-01T10:00:00Z', { cerradaEn: undefined });
    expect(estado([abierta], 'primera-sesion').ganadoEn).toBeUndefined();
  });

  it('ordena por fecha de cierre aunque la entrada venga desordenada', () => {
    const tarde = sesion(1, [20], '2026-03-10T10:00:00Z');
    const temprano = sesion(1, [20], '2026-03-01T10:00:00Z');
    expect(estado([tarde, temprano], 'primera-sesion').ganadoEn).toBe('2026-03-01T10:00:00Z');
  });
});

describe('récords', () => {
  it('cuenta un récord solo cuando se supera una marca previa', () => {
    const s = [
      sesion(1, [40], '2026-03-01T10:00:00Z'),
      sesion(2, [40], '2026-03-02T10:00:00Z'),
      sesion(3, [45], '2026-03-03T10:00:00Z'),
    ];
    expect(estado(s, 'primer-record').ganadoEn).toBe('2026-03-03T10:00:00Z');
    expect(estado(s, 'cinco-records').progreso).toBe(1);
  });

  it('cuenta un récord por ejercicio, no por sesión', () => {
    const primera = sesion(1, [40], '2026-03-01T10:00:00Z');
    primera.ejercicios = [{ itemId: 'a', ejercicioId: 'ej-a', series: [{ numero: 1, pesoKg: 40, repeticiones: 10 }] }];
    const segunda = sesion(2, [50], '2026-03-02T10:00:00Z');
    segunda.ejercicios = [
      { itemId: 'a', ejercicioId: 'ej-a', series: [{ numero: 1, pesoKg: 50, repeticiones: 10 }] },
      { itemId: 'b', ejercicioId: 'ej-b', series: [{ numero: 1, pesoKg: 30, repeticiones: 10 }] },
    ];
    // Solo ej-a supera una marca; ej-b es nuevo pero no cuenta como récord.
    expect(estado([primera, segunda], 'cinco-records').progreso).toBe(1);
  });
});

describe('tonelaje y esfuerzo', () => {
  it('una tonelada en una sola sesión y esfuerzo máximo', () => {
    // 4 series × 30 kg × 10 = 1.200 kg
    const s = [sesion(1, [30, 30, 30, 30], '2026-03-01T10:00:00Z', { esfuerzo: 9 })];
    expect(estado(s, 'una-tonelada').ganadoEn).toBeTruthy();
    expect(estado(s, 'a-fondo').ganadoEn).toBeTruthy();
  });

  it('el tonelaje acumulado suma todas las sesiones', () => {
    // 10 sesiones × 1.200 kg = 12.000 kg
    const s = Array.from({ length: 10 }, (_, i) => sesion(1, [30, 30, 30, 30], `2026-03-${String(i + 1).padStart(2, '0')}T10:00:00Z`));
    expect(estado(s, 'diez-toneladas').ganadoEn).toBeTruthy();
    expect(estado(s, 'cincuenta-toneladas').progreso).toBe(12000);
  });

  it('a-fondo exige esfuerzo 9 o 10', () => {
    const suave = [sesion(1, [20], '2026-03-01T10:00:00Z', { esfuerzo: 8 })];
    const duro = [sesion(1, [20], '2026-03-01T10:00:00Z', { esfuerzo: 10 })];
    expect(estado(suave, 'a-fondo').ganadoEn).toBeUndefined();
    expect(estado(duro, 'a-fondo').ganadoEn).toBeTruthy();
  });

  it('buena comunicación cuenta los comentarios de las sesiones', () => {
    const s = Array.from({ length: 5 }, (_, i) => sesion(1, [20], `2026-03-0${i + 1}T10:00:00Z`, { comentario: 'Bien' }));
    expect(estado(s, 'buena-comunicacion').ganadoEn).toBe('2026-03-05T10:00:00Z');
  });
});

describe('progreso y logros nuevos', () => {
  it('el progreso nunca supera la meta', () => {
    const s = Array.from({ length: 30 }, (_, i) => sesion(1, [20], `2026-03-${String(i + 1).padStart(2, '0')}T10:00:00Z`));
    const constancia = estado(s, 'diez-sesiones');
    expect(constancia.progreso).toBe(constancia.definicion.meta);
  });

  it('logrosNuevos devuelve solo lo que gana la última sesión', () => {
    const antes = [sesion(1, [40], '2026-03-01T10:00:00Z')];
    const despues = [...antes, sesion(2, [50], '2026-03-02T10:00:00Z', { comentario: 'bien' })];
    expect(logrosNuevos(antes, despues).map((l) => l.id)).toEqual(['primer-record']);
  });

  it('logrosNuevos no repite logros ya ganados', () => {
    const s = [sesion(1, [40], '2026-03-01T10:00:00Z')];
    expect(logrosNuevos(s, s)).toEqual([]);
  });
});
