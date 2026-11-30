// schema.sql se ejecuta AUTOMÁTICAMENTE en el Supabase real en cada despliegue.
// Por eso: (1) nunca puede contener sentencias destructivas y (2) debe poder aplicarse una y otra vez.
import { describe, it, expect } from 'vitest';
import { leer } from '../utils.js';

/** schema.sql sin comentarios "-- …" (para que un comentario no cuente como sentencia) */
const sql = leer('supabase/schema.sql').replace(/--[^\n]*/g, '').toLowerCase();
const coincidencias = (re) => [...sql.matchAll(re)].map((m) => m[0].replace(/\s+/g, ' ').trim());

describe('schema.sql es seguro para desplegarse automáticamente', () => {
  it.each([
    ['drop table', /\bdrop\s+table\b/g],
    ['drop schema', /\bdrop\s+schema\b/g],
    ['drop column', /\bdrop\s+column\b/g],
    ['drop view', /\bdrop\s+(materialized\s+)?view\b/g],
    ['drop type', /\bdrop\s+type\b/g],
    ['drop extension', /\bdrop\s+extension\b/g],
    ['drop function', /\bdrop\s+function\b/g],
    ['truncate', /\btruncate\b/g],
    ['alter table … drop', /\balter\s+table\s+[^;]*\bdrop\b(?!\s+not\s+null)[^;]*/g],
    ['alter table … rename', /\balter\s+table\s+[^;]*\brename\b[^;]*/g],
  ])('no contiene "%s"', (_nombre, re) => {
    expect(coincidencias(re)).toEqual([]);
  });

  it('todo "delete from" tiene un "where" (nunca borra una tabla entera)', () => {
    const sinWhere = coincidencias(/\bdelete\s+from\s+[^;]*;/g).filter((s) => !/\bwhere\b/.test(s));
    expect(sinWhere).toEqual([]);
  });

  it('todo "drop policy" va seguido de su "create policy" (se reemplaza, no se elimina)', () => {
    const quitadas = coincidencias(/\bdrop\s+policy\s+if\s+exists\s+(\w+)/g).map((s) => s.split(' ').pop());
    const creadas = new Set(coincidencias(/\bcreate\s+policy\s+(\w+)/g).map((s) => s.split(' ').pop()));
    expect(quitadas.filter((p) => !creadas.has(p))).toEqual([]);
    expect(coincidencias(/\bdrop\s+policy\s+(?!if\s+exists)\w+/g)).toEqual([]);
  });

  it('todo "drop trigger" va seguido de su "create trigger"', () => {
    const quitados = coincidencias(/\bdrop\s+trigger\s+if\s+exists\s+(\w+)/g).map((s) => s.split(' ').pop());
    const creados = new Set(coincidencias(/\bcreate\s+trigger\s+(\w+)/g).map((s) => s.split(' ').pop()));
    expect(quitados.filter((t) => !creados.has(t))).toEqual([]);
  });
});

describe('schema.sql se puede aplicar una y otra vez (idempotente)', () => {
  it('las tablas se crean con "if not exists"', () => {
    expect(coincidencias(/\bcreate\s+table\s+(?!if\s+not\s+exists)\S+/g)).toEqual([]);
  });
  it('los índices, esquemas y extensiones se crean con "if not exists"', () => {
    expect(coincidencias(/\bcreate\s+(unique\s+)?index\s+(?!if\s+not\s+exists)\S+/g)).toEqual([]);
    expect(coincidencias(/\bcreate\s+schema\s+(?!if\s+not\s+exists)\S+/g)).toEqual([]);
    expect(coincidencias(/\bcreate\s+extension\s+(?!if\s+not\s+exists)\S+/g)).toEqual([]);
  });
  it('las funciones se crean con "create or replace"', () => {
    expect(coincidencias(/\bcreate\s+function\b/g)).toEqual([]);
  });
  it('las columnas nuevas se añaden con "add column if not exists"', () => {
    expect(coincidencias(/\badd\s+column\s+(?!if\s+not\s+exists)\S+/g)).toEqual([]);
  });
});

describe('verificación del despliegue (dev/db/verificacion.sql)', () => {
  const verificacion = leer('dev/db/verificacion.sql');
  const lista = (nombre) => {
    const bloque = verificacion.match(new RegExp(`${nombre} text\\[\\] := array\\[([^\\]]*)\\]`))[1];
    return [...bloque.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  };
  const funcionesDelEsquema = new Set(coincidencias(/create\s+or\s+replace\s+function\s+public\.(\w+)/g).map((s) => s.split('.').pop()));

  it('exige TODAS las funciones de schema.sql (si añades una, añádela también a la verificación)', () => {
    const exigidas = new Set(lista('necesarias'));
    expect([...funcionesDelEsquema].filter((f) => !exigidas.has(f))).toEqual([]);
    expect([...exigidas].filter((f) => !funcionesDelEsquema.has(f))).toEqual([]);
  });

  it('las funciones públicas de la verificación son exactamente las que schema.sql da a "anon"', () => {
    const deAnon = [...leer('supabase/schema.sql').matchAll(/grant execute on function public\.(\w+)\([^)]*\)\s+to anon/g)].map((m) => m[1]);
    expect(lista('publicas').sort()).toEqual(deAnon.sort());
  });
});
