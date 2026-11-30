/** Chat de los grupos (tabla messages + tiempo real). */
import { sb, ok } from '../core/supabase.js';
import { state } from '../core/state.js';

/** Últimos mensajes de un grupo, del más antiguo al más reciente */
export async function ultimosMensajes(/** @type {string} */ gid, limite = 200) {
  const data = ok(await sb.from('messages').select('id, user_id, contenido, created_at').eq('group_id', gid)
    .order('created_at', { ascending: false }).limit(limite));
  return data.reverse();
}

/** Envía un mensaje y devuelve la fila creada */
export async function enviarMensaje(/** @type {string} */ gid, /** @type {string} */ uid, /** @type {string} */ texto) {
  return ok(await sb.from('messages').insert({ group_id: gid, user_id: uid, contenido: texto }).select().single());
}

/** Cierra la conexión en tiempo real del chat abierto (si la hay) */
export function limpiarCanal() {
  if (state.channel) { sb.removeChannel(state.channel); state.channel = null; }
}

/**
 * Escucha los mensajes nuevos de un grupo en tiempo real.
 * Cada canal tiene un nombre único: al recargar la vista no se reutiliza uno ya suscrito.
 * @param {string} gid
 * @param {(mensaje: any) => void} alRecibir
 */
export function suscribirMensajes(gid, alRecibir) {
  limpiarCanal();
  state.channel = sb.channel(`grupo-${gid}-${Date.now()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${gid}` },
      (payload) => alRecibir(payload.new))
    .subscribe();
}
