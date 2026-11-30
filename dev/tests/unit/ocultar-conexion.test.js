// Seguridad del despliegue: un error de conexión NUNCA puede mostrar la cadena de conexión,
// ni un trozo de la contraseña, en los registros públicos de GitHub (resumen, issue, logs).
// (Todas las contraseñas de estos tests son INVENTADAS.)
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { ocultarConexion, diagnosticoConexion, validarUri } from '../../scripts/ocultar-conexion.js';

const REF = 'abcdefghijklmnopqrst';
const SERVIDOR = 'aws-1-eu-central-1.pooler.supabase.com';
const URI_OK = `postgresql://postgres.${REF}:ClaveInventada123@${SERVIDOR}:5432/postgres`;
const URI_CON_ARROBA = `postgresql://postgres.${REF}:Inventada@9999@${SERVIDOR}:5432/postgres`;

/**
 * Ningún dato sensible aparece en el texto: trozos de contraseña, la referencia del proyecto,
 * el servidor concreto o la URI completa. (Los textos de ayuda fijos pueden nombrar
 * "pooler.supabase.com" o "postgresql://" como ejemplo: eso no es un dato de nadie.)
 */
const limpio = (texto) => !new RegExp(['Inventada', '9999@', REF, 'aws-1-eu-central-1', 'postgresql://postgres'].join('|'), 'i').test(texto);

describe('ocultarConexion()', () => {
  it('borra una URI completa', () => {
    expect(limpio(ocultarConexion(`no se pudo usar ${URI_OK} hoy`))).toBe(true);
  });

  it('borra un trozo de contraseña pegado al servidor (el error real que se filtró)', () => {
    const error = `psql: error: could not translate host name "9999@${SERVIDOR}" to address: Name or service not known`;
    const resultado = ocultarConexion(error);
    expect(limpio(resultado)).toBe(true);
    expect(resultado).toContain('could not translate host name');
  });

  it('borra el servidor, el usuario del pooler y la referencia del proyecto', () => {
    const texto = `connection to server at "${SERVIDOR}" (1.2.3.4), port 5432 failed: FATAL: password authentication failed for user "postgres.${REF}"`;
    expect(limpio(ocultarConexion(texto))).toBe(true);
  });

  it('NO toca los errores normales de SQL (que no contienen datos de conexión)', () => {
    const error = 'psql:supabase/schema.sql:412: ERROR:  syntax error at or near "selec"';
    expect(ocultarConexion(error)).toBe(error);
  });
});

describe('diagnosticoConexion()', () => {
  it.each([
    [`could not translate host name "9999@${SERVIDOR}" to address`, 'caracteres'],
    [`FATAL: password authentication failed for user "postgres.${REF}"`, 'contraseña incorrectos'],
    [`connection to server at "${SERVIDOR}" failed: Network is unreachable`, 'Session pooler'],
  ])('explica la causa sin repetir el mensaje original (%#)', (error, pista) => {
    const d = diagnosticoConexion(error);
    expect(d).toContain(pista);
    expect(limpio(d)).toBe(true);
  });

  it('devuelve null si el error no es de conexión', () => {
    expect(diagnosticoConexion('ERROR: relation "x" does not exist')).toBeNull();
  });
});

describe('validarUri() (antes de conectar)', () => {
  it('acepta la URI correcta del Session pooler', () => {
    expect(validarUri(URI_OK)).toBeNull();
  });
  it.each([
    [undefined, 'Falta el secreto'],
    ['', 'Falta el secreto'],
    [URI_CON_ARROBA, 'más de una "@"'],
    [`postgresql://postgres.${REF}:[YOUR-PASSWORD]@${SERVIDOR}:5432/postgres`, '[YOUR-PASSWORD]'],
    [`postgresql://postgres:ClaveInventada@db.${REF}.supabase.co:5432/postgres`, 'Session pooler'],
    [`postgresql://postgres.${REF}:ClaveInventada@${SERVIDOR}:6543/postgres`, 'puerto 6543'],
    ['https://algo', 'postgresql://'],
  ])('rechaza una URI incorrecta (%#)', (uri, pista) => {
    const problema = validarUri(uri);
    expect(problema).toContain(pista);
    expect(limpio(problema)).toBe(true);
  });
});

describe('uso real desde el script de despliegue (línea de comandos)', () => {
  const ejecutar = (args, opciones) => spawnSync(process.execPath, ['dev/scripts/ocultar-conexion.js', ...args],
    { encoding: 'utf8', ...opciones });

  it('--validar sale con error y sin mostrar la URI si tiene una "@" de más', () => {
    const r = ejecutar(['--validar'], { env: { ...process.env, SUPABASE_DB_URL: URI_CON_ARROBA } });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('más de una "@"');
    expect(limpio(r.stdout + r.stderr)).toBe(true);
  });

  it('--validar pasa con una URI correcta', () => {
    const r = ejecutar(['--validar'], { env: { ...process.env, SUPABASE_DB_URL: URI_OK } });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
  });

  it('limpia un error de conexión recibido por la entrada estándar', () => {
    const r = ejecutar([], { input: `psql: error: could not translate host name "9999@${SERVIDOR}" to address\n` });
    expect(r.stdout).toContain('no es válida');
    expect(limpio(r.stdout)).toBe(true);
  });
});
