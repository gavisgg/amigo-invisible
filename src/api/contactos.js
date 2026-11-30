/** Contactos del usuario (tabla contacts). */
import { sb, ok } from '../core/supabase.js';
import { porNombre } from '../lib/formato.js';

/** Mis contactos con su perfil, ordenados por nombre */
export async function misContactos(/** @type {string} */ uid) {
  const data = ok(await sb.from('contacts')
    .select('contact:profiles!contacts_contact_id_fkey(id, username, nombre)').eq('owner_id', uid));
  return data.map((r) => r.contact).filter(Boolean).sort(porNombre);
}

/** Ids de mis contactos */
export async function idsContactos(/** @type {string} */ uid) {
  const data = ok(await sb.from('contacts').select('contact_id').eq('owner_id', uid));
  return new Set(data.map((c) => c.contact_id));
}

export async function agregarContacto(/** @type {string} */ uid, /** @type {string} */ contactId) {
  ok(await sb.from('contacts').insert({ owner_id: uid, contact_id: contactId }));
}

export async function quitarContacto(/** @type {string} */ uid, /** @type {string} */ contactId) {
  ok(await sb.from('contacts').delete().eq('owner_id', uid).eq('contact_id', contactId));
}
