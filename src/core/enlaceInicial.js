// @ts-check
/**
 * Enlace con el que se ha abierto la web.
 * Hay que leerlo ANTES de crear el cliente de Supabase, porque Supabase procesa
 * el enlace de "recuperar contraseña" (#access_token=…&type=recovery) y limpia la URL.
 * Por eso este módulo es lo primero que importa core/supabase.js.
 */
export const hashInicial = location.hash;

/** true si se llega desde el enlace del correo de recuperar contraseña */
export const vieneDeRecuperacion = /[#&]type=recovery/.test(hashInicial);

/** Mensaje de error del enlace (caducado, ya usado…) o null */
export const errorEnlace = (() => {
  const m = hashInicial.match(/error_description=([^&]+)/);
  return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
})();
