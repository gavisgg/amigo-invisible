/** Grupos, participantes y sorteo. */
import { sb, ok } from '../core/supabase.js';
import { porNombre } from '../lib/formato.js';

/** Grupos que puedo ver (los míos; el admin ve todos) */
export async function listarGrupos() {
  return ok(await sb.from('groups').select('*'));
}

/** Ids de los grupos en los que participo */
export async function misGrupos(/** @type {string} */ uid) {
  const data = ok(await sb.from('group_members').select('group_id').eq('user_id', uid));
  return new Set(data.map((r) => r.group_id));
}

/**
 * Número de participantes de cada grupo.
 * @param {string[]} ids
 * @returns {Promise<Record<string, number>>}
 */
export async function contarMiembros(ids) {
  if (!ids.length) return {};
  const data = ok(await sb.from('group_members').select('group_id').in('group_id', ids));
  /** @type {Record<string, number>} */
  const c = {};
  data.forEach((r) => { c[r.group_id] = (c[r.group_id] || 0) + 1; });
  return c;
}

/** Un grupo (o null si no existe o no lo puedo ver) */
export async function obtenerGrupo(/** @type {string} */ id) {
  return ok(await sb.from('groups').select('*').eq('id', id).maybeSingle());
}

/** Perfiles de los participantes de un grupo, ordenados por nombre */
export async function miembrosDeGrupo(/** @type {string} */ id) {
  const data = ok(await sb.from('group_members').select('user_id, profiles(id, username, nombre)').eq('group_id', id));
  return data.map((r) => r.profiles).filter(Boolean).sort(porNombre);
}

/** Solo MI asignación del sorteo (el resto se consulta bajo demanda) */
export async function miAsignacion(/** @type {string} */ gid, /** @type {string} */ uid) {
  const data = ok(await sb.from('assignments').select('giver_id, receiver_id').eq('group_id', gid).eq('giver_id', uid));
  return data[0] || null;
}

/**
 * Crea el grupo y hace el sorteo en el servidor. Devuelve el id del grupo.
 * @param {{ nombre: string, descripcion: string, limite: number, fecha: string, miembros: string[], incluirme: boolean }} g
 */
export async function crearGrupo(g) {
  return ok(await sb.rpc('crear_grupo', {
    p_nombre: g.nombre, p_descripcion: g.descripcion, p_limite: g.limite, p_fecha: g.fecha,
    p_miembros: g.miembros, p_incluirme: g.incluirme,
  }));
}

/**
 * Edita los datos del grupo (solo admin o creador). No toca participantes ni el sorteo.
 * @param {string} gid
 * @param {{ nombre: string, descripcion: string, limite: number, fecha: string }} g
 */
export async function editarGrupo(gid, g) {
  ok(await sb.rpc('editar_grupo', {
    p_group: gid, p_nombre: g.nombre, p_descripcion: g.descripcion, p_limite: g.limite, p_fecha: g.fecha,
  }));
}

/**
 * Consulta el sorteo bajo demanda (solo admin o creador del grupo).
 * @param {string} gid
 * @param {string | null} uid  persona consultada (null con modo "todo")
 * @param {'regala' | 'recibe' | 'todo'} modo
 * @returns {Promise<{ giver_id: string, receiver_id: string }[]>}
 */
export async function consultarSorteo(gid, uid, modo) {
  return ok(await sb.rpc('consultar_sorteo', { p_group: gid, p_user: uid, p_modo: modo }));
}
