/** Inicio de sesión, registro, perfil y contraseña (Supabase Auth + tabla profiles). */
import { sb, ok } from '../core/supabase.js';
import { cfg } from '../core/config.js';
import { state, limpiarSesion } from '../core/state.js';
import { t } from '../i18n/index.js';
import { cargarMiEmail } from './correos.js';

/** El usuario escribe "pepe" y Supabase recibe el email interno "pepe@amigo-invisible.local" */
const emailDe = (/** @type {string} */ username) => `${username.toLowerCase()}@${cfg.EMAIL_DOMAIN}`;

/** Sesión guardada en el navegador (o null) */
export async function obtenerSesion() {
  const { data } = await sb.auth.getSession();
  return data.session;
}

/**
 * Mantiene state.session al día y detecta la entrada desde un enlace de recuperación.
 * No se hacen llamadas a Supabase aquí dentro (recomendación de supabase-js).
 */
export function escucharSesion() {
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') limpiarSesion();
    else if (session) state.session = session;
    if (event === 'PASSWORD_RECOVERY') state.recuperando = true;
  });
}

/** @param {string} username @param {string} password */
export async function iniciarSesion(username, password) {
  const data = ok(await sb.auth.signInWithPassword({ email: emailDe(username), password }));
  state.session = data.session;
  state.me = null;
}

/**
 * Crea la cuenta. El perfil, el correo real y los contactos de la invitación los crea el servidor.
 * @param {string} username @param {string} password
 * @param {Record<string, string>} metadata  username, nombre, email_real, invitacion…
 */
export async function registrar(username, password, metadata) {
  const data = ok(await sb.auth.signUp({ email: emailDe(username), password, options: { data: metadata } }));
  if (!data.session) throw new Error(t('auth.confirmEmail'));
  state.session = data.session;
  state.me = null;
}

export async function cerrarSesion() {
  await sb.auth.signOut();
  limpiarSesion();
}

/** @param {string} password */
export async function cambiarPassword(password) {
  ok(await sb.auth.updateUser({ password }));
  state.recuperando = false;
  state.me = null;
}

/** @param {string} username */
export async function usernameDisponible(username) {
  return ok(await sb.rpc('username_disponible', { p_username: username }));
}

/** Comprueba el fichero de super admin ANTES de crear la cuenta (no lo consume) */
export async function verificarTokenAdmin(/** @type {string} */ token, /** @type {string} */ username) {
  ok(await sb.rpc('verificar_token_admin', { p_token: token, p_username: username }));
}

/** Convierte al usuario actual en super admin (consume el fichero) */
export async function reclamarAdmin(/** @type {string} */ token) {
  ok(await sb.rpc('reclamar_admin', { p_token: token }));
}

/** Carga mi perfil y mi correo en el estado. Si la cuenta ya no existe, cierra la sesión. */
export async function cargarPerfil() {
  const data = ok(await sb.from('profiles').select('*').eq('id', state.session.user.id).maybeSingle());
  if (!data) {
    await sb.auth.signOut();
    limpiarSesion();
    throw new Error(t('err.accountGone'));
  }
  state.me = data;
  await cargarMiEmail();
}
