/**
 * Protege la cadena de conexión a la base de datos (SUPABASE_DB_URL) en el despliegue.
 *
 *  - ocultarConexion(texto): borra de un mensaje cualquier rastro de la URI, del usuario,
 *    de la contraseña o del servidor (GitHub solo oculta un secreto si aparece COMPLETO;
 *    un trozo de la contraseña quedaría a la vista en un repositorio público).
 *  - diagnosticoConexion(texto): si el error es de CONEXIÓN, devuelve una explicación clara
 *    SIN mostrar el mensaje original (que podría contener la URI). Si no, null.
 *  - validarUri(uri): comprueba la URI ANTES de conectar, sin mostrarla. Devuelve un problema o null.
 *
 * Uso desde dev/scripts/desplegar-esquema.sh:
 *   node dev/scripts/ocultar-conexion.js --validar          (lee SUPABASE_DB_URL; sale con 1 si hay un problema)
 *   node dev/scripts/ocultar-conexion.js < errores.log      (imprime el error ya limpio)
 */
import { fileURLToPath } from 'node:url';

const OCULTO = '‹oculto›';

/** @param {string} texto */
export function ocultarConexion(texto) {
  return String(texto)
    // URIs completas: postgresql://usuario:contraseña@servidor:puerto/bd
    .replace(/postgres(?:ql)?:\/\/\S+/gi, `${OCULTO}`)
    // Cualquier cosa "algo@servidor-de-supabase" (p. ej. un trozo de contraseña delante del servidor)
    .replace(/[^\s"'()]*@[^\s"'()]*(?:pooler\.supabase\.com|supabase\.co)\S*/gi, OCULTO)
    // Servidores de Supabase sueltos
    .replace(/[^\s"'()]*(?:pooler\.supabase\.com|supabase\.co)\S*/gi, OCULTO)
    // Usuario del pooler: postgres.<referencia-del-proyecto>
    .replace(/\bpostgres\.[a-z0-9]{10,}\b/gi, OCULTO);
}

/** @param {string} texto */
export function diagnosticoConexion(texto) {
  const t = String(texto);
  if (/could not translate host name|Name or service not known|invalid (connection|URI)|missing "=" after/i.test(t)) {
    return 'La dirección de SUPABASE_DB_URL no es válida. Causa habitual: la contraseña contiene caracteres '
      + 'especiales (@ : / # ? %) que rompen la dirección. Solución: genera una contraseña nueva '
      + '(Project Settings → Database → Reset database password → Generate) y actualiza el secreto.';
  }
  if (/password authentication failed|authentication failed|Tenant or user not found/i.test(t)) {
    return 'Usuario o contraseña incorrectos en SUPABASE_DB_URL. Revisa el secreto (usuario "postgres.<referencia>" '
      + 'y la contraseña actual de la base de datos).';
  }
  if (/Network is unreachable|could not connect|Connection refused|timeout expired|connection to server .* failed/i.test(t)) {
    return 'No se ha podido conectar a la base de datos. Usa la URI del Session pooler (puerto 5432, servidor '
      + '"…pooler.supabase.com"): la conexión directa no funciona desde GitHub (no tiene IPv6). '
      + 'Comprueba también que el proyecto de Supabase no esté pausado.';
  }
  return null;
}

/** @param {string | undefined} uri */
export function validarUri(uri) {
  if (!uri) return 'Falta el secreto SUPABASE_DB_URL en el environment "produccion".';
  if (!/^postgres(?:ql)?:\/\//i.test(uri)) return 'SUPABASE_DB_URL debe empezar por "postgresql://".';
  if ((uri.match(/@/g) || []).length !== 1) {
    return 'SUPABASE_DB_URL contiene más de una "@": la contraseña tiene caracteres especiales que rompen la dirección. '
      + 'Genera una contraseña nueva sin ellos (Project Settings → Database → Reset database password → Generate) '
      + 'o escribe "@" como "%40".';
  }
  if (/\[YOUR-PASSWORD\]/i.test(uri)) return 'SUPABASE_DB_URL todavía contiene "[YOUR-PASSWORD]": sustitúyelo por la contraseña.';
  let url;
  try { url = new URL(uri.replace(/^postgres(ql)?:/i, 'http:')); } catch { return 'SUPABASE_DB_URL no es una dirección válida.'; }
  if (!url.hostname.endsWith('pooler.supabase.com')) {
    return 'SUPABASE_DB_URL no es la del Session pooler (el servidor debe terminar en "pooler.supabase.com"). '
      + 'La conexión directa no funciona desde GitHub (no tiene IPv6).';
  }
  if (url.port && url.port !== '5432') {
    return `SUPABASE_DB_URL usa el puerto ${url.port}: el Session pooler usa el 5432 (el 6543 es el Transaction pooler).`;
  }
  return null;
}

// --- Uso desde la línea de comandos ---
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--validar')) {
    const problema = validarUri(process.env.SUPABASE_DB_URL);
    if (problema) { console.log(problema); process.exit(1); }
    process.exit(0);
  }
  let entrada = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => { entrada += d; });
  process.stdin.on('end', () => {
    const diagnostico = diagnosticoConexion(entrada);
    // Error de conexión: SOLO la explicación (el mensaje original podría contener la URI)
    process.stdout.write(diagnostico ? `${diagnostico}\n` : ocultarConexion(entrada));
  });
}
