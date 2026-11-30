// Reglas de validación (deben coincidir con las de la base de datos).
import { describe, it, expect } from 'vitest';
import { USERNAME_RE, EMAIL_RE, INVITACION_RE, PASSWORD_MIN } from '../../../src/lib/validacion.js';
import { leer } from '../utils.js';

describe('username', () => {
  it.each(['ana', 'pepe_1', 'j.gavina', 'a-b-c', 'x'.repeat(20)])('acepta "%s"', (u) => {
    expect(USERNAME_RE.test(u)).toBe(true);
  });
  it.each(['ab', 'x'.repeat(21), 'Pepe', 'con espacio', 'ñandú', 'pepe@x', '', '<script>'])('rechaza "%s"', (u) => {
    expect(USERNAME_RE.test(u)).toBe(false);
  });
  it('es la misma regla que en supabase/schema.sql', () => {
    expect(leer('supabase/schema.sql')).toContain("username ~ '^[a-z0-9_.-]{3,20}$'");
  });
});

describe('correo', () => {
  it.each(['ana@gmail.com', 'a.b+c@outlook.es', 'x@y.co'])('acepta "%s"', (e) => {
    expect(EMAIL_RE.test(e)).toBe(true);
  });
  it.each(['ana', 'ana@', '@gmail.com', 'ana@gmail', 'ana @gmail.com', 'ana@gmail.com\nBcc: x@y.z'])('rechaza %j', (e) => {
    expect(EMAIL_RE.test(e)).toBe(false);
  });
});

describe('invitación y contraseña', () => {
  it('el código de invitación es hexadecimal', () => {
    expect(INVITACION_RE.test('a1b2c3d4e5f6')).toBe(true);
    expect(INVITACION_RE.test('xyz')).toBe(false);
    expect(INVITACION_RE.test('abc"><script>')).toBe(false);
  });
  it('la contraseña mínima es de 8 caracteres', () => {
    expect(PASSWORD_MIN).toBe(8);
  });
});
