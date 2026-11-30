// Todo mensaje de error que puede devolver el servidor tiene traducción (clave srv.*).
import { describe, it, expect, afterEach } from 'vitest';
import es from '../../../src/i18n/es.js';
import { server, setLang } from '../../../src/i18n/index.js';
import { leer } from '../utils.js';

const traducidos = new Set(Object.entries(es).filter(([k]) => k.startsWith('srv.')).map(([, v]) => v));

// Errores de la Edge Function que la web nunca puede provocar (solo con peticiones manuales)
const SOLO_PETICIONES_MANUALES = ['Método no permitido'];

afterEach(() => setLang('es'));

describe('errores del servidor', () => {
  it('cada `raise exception` de supabase/schema.sql tiene su clave srv.*', () => {
    const mensajes = [...leer('supabase/schema.sql').matchAll(/raise exception '([^']+)'/g)].map((m) => m[1]);
    expect(mensajes.length).toBeGreaterThan(20);
    expect([...new Set(mensajes)].filter((m) => !traducidos.has(m))).toEqual([]);
  });

  it('cada error de la Edge Function "correos" tiene su clave srv.*', () => {
    const mensajes = [...leer('supabase/functions/correos/index.ts').matchAll(/error: '([^']+)'/g)].map((m) => m[1]);
    const sinTraducir = mensajes.filter((m) => !traducidos.has(m) && !SOLO_PETICIONES_MANUALES.includes(m));
    expect(sinTraducir).toEqual([]);
  });

  it('server() traduce un error del servidor al idioma actual', () => {
    const mensaje = 'Hacen falta al menos 3 participantes';
    expect(server(mensaje)).toBe(mensaje);
    setLang('en');
    expect(server(mensaje)).toBe('At least 3 participants are needed');
    expect(server('Mensaje desconocido')).toBeNull();
  });
});
