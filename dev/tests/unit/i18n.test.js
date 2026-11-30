// Traducciones: los tres idiomas completos y coherentes, y ninguna clave inventada en el código.
import { describe, it, expect, afterEach } from 'vitest';
import es from '../../../src/i18n/es.js';
import en from '../../../src/i18n/en.js';
import de from '../../../src/i18n/de.js';
import { t, setLang, idioma, locale, LANGS } from '../../../src/i18n/index.js';
import { archivosJs, leer } from '../utils.js';

const IDIOMAS = { es, en, de };
const variables = (texto) => [...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(() => setLang('es'));

describe('diccionarios', () => {
  it.each(['en', 'de'])('%s tiene exactamente las mismas claves que es', (lang) => {
    const faltan = Object.keys(es).filter((k) => !(k in IDIOMAS[lang]));
    const sobran = Object.keys(IDIOMAS[lang]).filter((k) => !(k in es));
    expect({ faltan, sobran }).toEqual({ faltan: [], sobran: [] });
  });

  it.each(Object.keys(IDIOMAS))('%s no tiene textos vacíos', (lang) => {
    const vacios = Object.entries(IDIOMAS[lang]).filter(([, v]) => typeof v !== 'string' || !v.trim()).map(([k]) => k);
    expect(vacios).toEqual([]);
  });

  it('cada texto usa las mismas {variables} en los tres idiomas', (/* ej. {name}, {n} */) => {
    const distintas = Object.keys(es).filter((k) =>
      ['en', 'de'].some((l) => JSON.stringify(variables(IDIOMAS[l][k] ?? '')) !== JSON.stringify(variables(es[k]))));
    expect(distintas).toEqual([]);
  });

  it('hay un diccionario por cada idioma del selector', () => {
    expect(Object.keys(LANGS).sort()).toEqual(Object.keys(IDIOMAS).sort());
  });
});

describe('claves usadas en el código', () => {
  it('toda clave t("…") que aparece en src/ existe en es.js', () => {
    const usadas = new Set();
    for (const archivo of archivosJs('src')) {
      for (const m of leer(archivo).matchAll(/\bt\(\s*'([a-z0-9]+\.[A-Za-z0-9]+)'/g)) usadas.add(m[1]);
    }
    expect(usadas.size).toBeGreaterThan(100);
    expect([...usadas].filter((k) => !(k in es))).toEqual([]);
  });
});

describe('t() y cambio de idioma', () => {
  it('sustituye variables y devuelve la clave si no existe', () => {
    expect(t('dash.hello', { name: 'Ana' })).toBe('Hola, Ana 👋');
    expect(t('clave.inexistente')).toBe('clave.inexistente');
  });

  it('cambia de idioma y de formato regional', () => {
    setLang('en');
    expect(idioma()).toBe('en');
    expect(locale()).toBe('en-GB');
    expect(t('nav.logout')).toBe(en['nav.logout']);
    setLang('de');
    expect(t('nav.logout')).toBe(de['nav.logout']);
  });

  it('ignora idiomas desconocidos', () => {
    setLang('xx');
    expect(idioma()).toBe('es');
  });
});
