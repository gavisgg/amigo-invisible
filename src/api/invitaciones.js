/** Enlaces de invitación (tabla invitaciones). */
import { sb, ok } from '../core/supabase.js';

/**
 * Invitación pendiente (?inv=CODIGO). Se guarda mientras dure la visita,
 * para no perderla al cambiar de pestaña o de idioma.
 */
export const invPendiente = {
  get() { try { return sessionStorage.getItem('invitacion'); } catch (_) { return null; } },
  set(/** @type {string} */ c) { try { sessionStorage.setItem('invitacion', c); } catch (_) { /* nada */ } },
  clear() { try { sessionStorage.removeItem('invitacion'); } catch (_) { /* nada */ } },
};

/** @type {{ code: string, data: any } | null} */
let cache = null;

/** Quién invita con este código: { id, nombre, username } o null */
export async function infoInvitacion(/** @type {string} */ code) {
  if (cache && cache.code === code) return cache.data;
  const data = ok(await sb.rpc('info_invitacion', { p_code: code }));
  cache = { code, data: (data && data[0]) || null };
  return cache.data;
}

/** Quién invita, si ya se consultó antes (sin llamar al servidor) */
export function invitadorEnCache(/** @type {string | null} */ code) {
  return code && cache && cache.code === code ? cache.data : null;
}

/** Mi código de invitación (lo crea la primera vez). Con regenerar = true lo renueva. */
export async function obtenerInvitacion(regenerar = false) {
  return ok(await sb.rpc('obtener_invitacion', { p_regenerar: regenerar }));
}

/** Acepta la invitación: los dos pasan a ser contactos */
export async function aceptarInvitacion(/** @type {string} */ code) {
  ok(await sb.rpc('aceptar_invitacion', { p_code: code }));
}

/** Enlace completo para compartir */
export const enlaceInvitacion = (/** @type {string} */ code) =>
  `${location.origin}${location.pathname}#/registro?inv=${code}`;
