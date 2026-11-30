// Fechas, dinero y ordenación.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { hoy, diasHasta, fmtFecha, fmtDinero, porNombre, ordenarGrupos } from '../../../src/lib/formato.js';
import { setLang } from '../../../src/i18n/index.js';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 1, 10, 0, 0)); // 1 de diciembre de 2026, 10:00 (hora local)
});
afterEach(() => {
  vi.useRealTimers();
  setLang('es');
});

describe('fechas', () => {
  it('hoy() devuelve la fecha local en formato YYYY-MM-DD', () => {
    expect(hoy()).toBe('2026-12-01');
  });

  it('diasHasta() cuenta días hacia delante y hacia atrás', () => {
    expect(diasHasta('2026-12-01')).toBe(0);
    expect(diasHasta('2026-12-02')).toBe(1);
    expect(diasHasta('2026-12-24')).toBe(23);
    expect(diasHasta('2026-11-30')).toBe(-1);
    expect(diasHasta('2027-01-01')).toBe(31);
  });

  it('fmtFecha() en los tres idiomas', () => {
    expect(fmtFecha('2026-12-05')).toBe('5 de diciembre de 2026');
    setLang('en');
    expect(fmtFecha('2026-12-05')).toBe('5 December 2026');
    setLang('de');
    expect(fmtFecha('2026-12-05')).toBe('5. Dezember 2026');
  });
});

describe('dinero', () => {
  // \s también admite el espacio "duro" que usa el formato europeo
  it('fmtDinero() en euros en los tres idiomas', () => {
    expect(fmtDinero(20)).toMatch(/^20,00\s€$/);
    setLang('en');
    expect(fmtDinero(20)).toBe('€20.00');
    setLang('de');
    expect(fmtDinero('15.5')).toMatch(/^15,50\s€$/);
  });
});

describe('ordenación', () => {
  it('ordenarGrupos(): primero los próximos (el más cercano antes), después los pasados (el más reciente antes)', () => {
    const grupos = [
      { id: 'pasado-antiguo', fecha: '2026-01-10' },
      { id: 'futuro-lejano', fecha: '2027-01-06' },
      { id: 'hoy', fecha: '2026-12-01' },
      { id: 'pasado-reciente', fecha: '2026-11-20' },
      { id: 'futuro-cercano', fecha: '2026-12-24' },
    ];
    expect(ordenarGrupos(grupos).map((g) => g.id))
      .toEqual(['hoy', 'futuro-cercano', 'futuro-lejano', 'pasado-reciente', 'pasado-antiguo']);
  });

  it('ordenarGrupos() no modifica la lista original', () => {
    const grupos = [{ fecha: '2027-01-01' }, { fecha: '2026-12-02' }];
    const copia = structuredClone(grupos);
    ordenarGrupos(grupos);
    expect(grupos).toEqual(copia);
  });

  it('porNombre() ordena por nombre respetando acentos', () => {
    const nombres = [{ nombre: 'Óscar' }, { nombre: 'ana' }, { nombre: 'Bea' }].sort(porNombre).map((p) => p.nombre);
    expect(nombres).toEqual(['ana', 'Bea', 'Óscar']);
  });
});
