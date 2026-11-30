/** Funciones del super admin (el servidor comprueba que de verdad lo eres). */
import { sb, ok } from '../core/supabase.js';
import { porNombre } from '../lib/formato.js';

/** Todos los usuarios (id, username, nombre), ordenados por nombre */
export async function listarUsuarios() {
  const data = ok(await sb.from('profiles').select('id, username, nombre'));
  return data.sort(porNombre);
}

/** Todos los usuarios con todos sus datos, por fecha de registro */
export async function listarUsuariosCompleto() {
  return ok(await sb.from('profiles').select('*').order('created_at'));
}

/** Todas las participaciones (group_id, user_id) */
export async function listarMembresias() {
  return ok(await sb.from('group_members').select('group_id, user_id'));
}

/** Correos de todos los usuarios. Si la tabla aún no existe (SQL sin actualizar), devuelve [] */
export async function listarCorreos() {
  const { data, error } = await sb.from('user_emails').select('user_id, email, verificado');
  return error ? [] : data;
}

export async function repetirSorteo(/** @type {string} */ gid) {
  ok(await sb.rpc('admin_repetir_sorteo', { gid }));
}

export async function anadirMiembro(/** @type {string} */ gid, /** @type {string} */ uid) {
  ok(await sb.rpc('admin_add_member', { gid, uid }));
}

export async function quitarMiembro(/** @type {string} */ gid, /** @type {string} */ uid) {
  ok(await sb.rpc('admin_remove_member', { gid, uid }));
}

export async function eliminarGrupo(/** @type {string} */ gid) {
  ok(await sb.rpc('admin_eliminar_grupo', { gid }));
}

export async function eliminarUsuario(/** @type {string} */ uid) {
  ok(await sb.rpc('admin_eliminar_usuario', { uid }));
}
