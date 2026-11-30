/** Correo real del usuario (tabla user_emails) y Edge Function "correos". */
import { sb, ok } from '../core/supabase.js';
import { state } from '../core/state.js';
import { t, idioma } from '../i18n/index.js';

/** Carga mi correo en state.email ({ email, verificado } o null) */
export async function cargarMiEmail() {
  const { data, error } = await sb.from('user_emails').select('email, verificado')
    .eq('user_id', state.me.id).maybeSingle();
  state.email = error ? state.email : (data || null);
}

/** Guarda o cambia mi correo (si cambia, vuelve a quedar sin confirmar) */
export async function guardarEmail(/** @type {string} */ email) {
  ok(await sb.rpc('guardar_email', { p_email: email }));
  await cargarMiEmail();
}

/** Confirma el correo con el token del enlace recibido */
export async function confirmarEmail(/** @type {string} */ token) {
  ok(await sb.rpc('confirmar_email', { p_token: token || '' }));
  if (state.session && state.me) await cargarMiEmail();
}

/**
 * Llama a la Edge Function "correos" y lanza el mensaje de error real si falla.
 * @param {Record<string, string>} body
 */
async function invocarCorreos(body) {
  const { data, error } = await sb.functions.invoke('correos', {
    body: { ...body, lang: idioma(), base: location.origin + location.pathname },
  });
  if (error) {
    let msg = error.message;
    try { const b = await error.context.json(); if (b && b.error) msg = b.error; } catch (_) { /* nada */ }
    if (/Failed to send a request|Failed to fetch|not found/i.test(msg)) msg = t('err.functions');
    throw new Error(msg);
  }
  return data;
}

/** Envía (o reenvía) el correo de confirmación a mi correo */
export const enviarConfirmacion = () => invocarCorreos({ accion: 'verificar' });

/** Envía el correo de recuperar contraseña (responde igual exista o no el usuario) */
export const pedirRecuperacion = (/** @type {string} */ username) => invocarCorreos({ accion: 'recuperar', username });
