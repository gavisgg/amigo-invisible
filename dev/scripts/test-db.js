/**
 * npm run test:db — tests de seguridad de la base de datos (pgTAP) sobre un Supabase LOCAL.
 *
 *  1. Comprueba que Docker está abierto y que NO se va a tocar ningún Supabase real.
 *  2. Copia supabase/schema.sql (y las funciones auxiliares de dev/db/) como migraciones TEMPORALES.
 *  3. Arranca un Supabase local y desechable (solo lo imprescindible: base de datos + Auth).
 *  4. Ejecuta los tests de supabase/tests/ (cada uno en una transacción que se deshace).
 *  5. SIEMPRE, pase lo que pase: detiene el Supabase local (sin guardar nada) y borra las copias temporales.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = process.cwd();
const MIGRACIONES = join(RAIZ, 'supabase', 'migrations');
const TEMPORALES = [
  ['supabase/schema.sql', '20000101000000_schema_temporal.sql'],
  ['dev/db/ayudantes.sql', '20000101000001_ayudantes_test_temporal.sql'],
];
// Servicios que los tests NO necesitan (arranca más rápido y consume menos)
const EXCLUIR = ['storage-api', 'imgproxy', 'kong', 'mailpit', 'postgrest', 'postgres-meta', 'studio',
  'edge-runtime', 'logflare', 'vector', 'supavisor'].join(',');

const supabase = (args, { mostrar = true } = {}) =>
  spawnSync(`supabase ${args}`, { cwd: RAIZ, shell: true, stdio: mostrar ? 'inherit' : 'pipe', encoding: 'utf8' });

function salir(mensaje, codigo = 1) {
  console.error(`\n❌ ${mensaje}\n`);
  process.exit(codigo);
}

// ---------------------------------------------------------------------
// 1. Comprobaciones de seguridad
// ---------------------------------------------------------------------
if (process.argv.slice(2).some((a) => /linked|db-url|project-ref/.test(a))) {
  salir('Este comando solo trabaja con el Supabase LOCAL. No se admiten --linked, --db-url ni --project-ref.');
}
if (process.env.SUPABASE_DB_URL && !/@(127\.0\.0\.1|localhost)[:/]/.test(process.env.SUPABASE_DB_URL)) {
  salir('SUPABASE_DB_URL apunta a una base de datos que no es local. Por seguridad no se ejecutan los tests.');
}
if (spawnSync('docker info', { shell: true, stdio: 'ignore' }).status !== 0) {
  salir('Docker no está disponible. Abre Docker Desktop, espera a "Engine running" y vuelve a intentarlo.');
}
if (existsSync(MIGRACIONES) && readdirSync(MIGRACIONES).some((f) => !f.includes('_temporal'))) {
  salir('supabase/migrations/ contiene migraciones reales: este script solo sabe trabajar con schema.sql.');
}

// ---------------------------------------------------------------------
// 5. Limpieza (se registra ANTES de arrancar para que ocurra siempre)
// ---------------------------------------------------------------------
let limpiado = false;
function limpiar() {
  if (limpiado) return;
  limpiado = true;
  console.log('\n🧹 Deteniendo el Supabase local (no queda nada encendido)…');
  supabase('stop --no-backup', { mostrar: false });
  for (const [, destino] of TEMPORALES) rmSync(join(MIGRACIONES, destino), { force: true });
  if (existsSync(MIGRACIONES) && readdirSync(MIGRACIONES).length === 0) rmSync(MIGRACIONES, { recursive: true });
}
process.on('exit', limpiar);
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(senal, () => { limpiar(); process.exit(130); });
}

// ---------------------------------------------------------------------
// 2–4. Preparar, arrancar y probar
// ---------------------------------------------------------------------
console.log('🧪 Tests de seguridad de la base de datos (Supabase LOCAL, desechable)\n');

supabase('stop --no-backup', { mostrar: false }); // por si quedó algo de una ejecución anterior

mkdirSync(MIGRACIONES, { recursive: true });
for (const [origen, destino] of TEMPORALES) copyFileSync(join(RAIZ, origen), join(MIGRACIONES, destino));

console.log('🐳 Arrancando el Supabase local (la primera vez descarga imágenes: puede tardar unos minutos)…');
if (supabase(`start -x ${EXCLUIR}`).status !== 0) {
  salir('No se pudo arrancar el Supabase local (mira el mensaje de arriba).');
}

console.log('\n🔎 Ejecutando los tests de supabase/tests/ …\n');
const resultado = supabase('test db');
if (resultado.status !== 0) salir('Hay tests de base de datos que FALLAN (detalle arriba).');

console.log('\n✅ Todos los tests de base de datos pasan.');
