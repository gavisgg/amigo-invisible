/**
 * npm run test:db — tests de seguridad de la base de datos (pgTAP) sobre un Supabase LOCAL.
 *
 *  1. Comprueba que Docker está abierto y que NO se va a tocar ningún Supabase real.
 *  2. Copia supabase/schema.sql (y las funciones auxiliares de dev/db/) como migraciones TEMPORALES.
 *  3. Arranca un Supabase local y desechable (solo lo imprescindible: base de datos + Auth).
 *  4. Prueba la red de seguridad del despliegue (dev/db/verificacion*.sql): debe pasar con el esquema
 *     correcto, fallar con esquemas saboteados y dejar la base de datos intacta.
 *  5. Ejecuta los tests de supabase/tests/ (cada uno en una transacción que se deshace).
 *  6. SIEMPRE, pase lo que pase: detiene el Supabase local (sin guardar nada) y borra las copias temporales.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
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

// ---------------------------------------------------------------------
// Red de seguridad del despliegue: se aplica igual que en producción
// (psql --single-transaction: verificacion_antes.sql + schema.sql + verificacion.sql)
// ---------------------------------------------------------------------
const contenedor = spawnSync('docker ps --filter "name=supabase_db_" --format "{{.Names}}"', { shell: true, encoding: 'utf8' })
  .stdout.trim().split('\n')[0];
if (!contenedor) salir('No se encuentra el contenedor de la base de datos local.');

/** Ejecuta SQL en la base de datos local en UNA transacción (como el despliegue). Devuelve { ok, salida } */
function psqlLocal(sql) {
  const r = spawnSync(`docker exec -i ${contenedor} psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 --single-transaction`,
    { shell: true, input: sql, encoding: 'utf8' });
  return { ok: r.status === 0, salida: `${r.stdout}${r.stderr}` };
}
const leerSql = (ruta) => readFileSync(join(RAIZ, ruta), 'utf8');
/**
 * Monta un despliegue igual que el de producción. El sabotaje (opcional) se mete JUSTO DESPUÉS de
 * schema.sql y antes de la verificación: así simula un schema.sql defectuoso.
 * (Si fuera antes, el propio schema.sql lo corregiría, p. ej. volviendo a activar el RLS.)
 */
const despliegue = (sabotajeTrasEsquema = '') =>
  [leerSql('dev/db/verificacion_antes.sql'), leerSql('supabase/schema.sql'), sabotajeTrasEsquema,
    leerSql('dev/db/verificacion.sql')].join('\n');

console.log('\n🛡️  Probando la red de seguridad del despliegue…');
const comprobaciones = [
  { nombre: 'schema.sql se puede volver a aplicar (idempotente) y la verificación pasa', sql: despliegue(), debeFallar: false },
  { nombre: 'detecta una tabla SIN RLS', debeFallar: true, motivo: 'NO tiene RLS',
    sql: despliegue('alter table public.contacts disable row level security;') },
  { nombre: 'detecta acceso SIN SESIÓN a una tabla', debeFallar: true, motivo: 'anon',
    sql: despliegue('grant select on public.messages to anon;') },
  { nombre: 'detecta PÉRDIDA DE DATOS', debeFallar: true, motivo: 'se habrían perdido datos',
    sql: [`select tests.crear_usuario('verificacion');`, leerSql('dev/db/verificacion_antes.sql'),
      `delete from auth.users where email like 'verificacion@%';`, leerSql('supabase/schema.sql'),
      leerSql('dev/db/verificacion.sql')].join('\n') },
];
let fallosRed = 0;
for (const c of comprobaciones) {
  const { ok, salida } = psqlLocal(c.sql);
  const correcto = c.debeFallar ? (!ok && salida.includes(c.motivo)) : ok;
  console.log(`   ${correcto ? '✅' : '❌'} ${c.nombre}`);
  if (!correcto) { fallosRed++; console.log(salida.split('\n').filter((l) => /ERROR|VERIFICACI/.test(l)).slice(0, 5).join('\n')); }
}
// Tras los sabotajes (todos deshechos por la transacción) la base de datos debe seguir intacta
const intacta = psqlLocal(`${leerSql('dev/db/verificacion_antes.sql')}\n${leerSql('dev/db/verificacion.sql')}`);
console.log(`   ${intacta.ok ? '✅' : '❌'} tras los sabotajes la base de datos sigue intacta (todo se deshizo)`);
if (!intacta.ok) fallosRed++;
if (fallosRed) salir('La red de seguridad del despliegue NO funciona como debe (detalle arriba).');

console.log('\n🔎 Ejecutando los tests de supabase/tests/ …\n');
const resultado = supabase('test db');
if (resultado.status !== 0) salir('Hay tests de base de datos que FALLAN (detalle arriba).');

console.log('\n✅ Todos los tests de base de datos pasan.');
