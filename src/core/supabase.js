// El enlace inicial se lee primero: Supabase limpia la URL al crearse el cliente
import './enlaceInicial.js';
import { cfg } from './config.js';

/** Único cliente de Supabase de la app (la librería se carga desde vendor/supabase.js). */
export const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);

/**
 * Devuelve los datos de una respuesta de Supabase o lanza su error.
 * @template T
 * @param {{ data: T, error: any }} res
 * @returns {T}
 */
export function ok(res) {
  if (res.error) throw res.error;
  return res.data;
}
