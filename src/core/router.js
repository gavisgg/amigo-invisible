// @ts-check
/**
 * Router genérico basado en el "#" de la URL (#/grupo/123?x=1).
 * No conoce las vistas: la tabla de rutas está en src/rutas.js.
 * Se usa "#" porque GitHub Pages no sabe redirigir rutas de una app de una sola página.
 */

/** @typedef {{ ruta: string, params: URLSearchParams }} Destino */

/** @type {((destino: Destino) => any) | null} */
let resolver = null;

/** Lee la ruta actual: "#/grupo/1?x=2" → { ruta: "/grupo/1", params } */
export function leerHash() {
  const [ruta, qs] = (location.hash.slice(1) || '/').split('?');
  return { ruta, params: new URLSearchParams(qs || '') };
}

/**
 * Arranca el router con la función que decide qué pintar en cada ruta.
 * @param {(destino: Destino) => any} fn
 */
export function iniciarRouter(fn) {
  resolver = fn;
  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); route(); });
}

/** Vuelve a pintar la vista de la ruta actual */
export function route() {
  return resolver ? resolver(leerHash()) : undefined;
}

/**
 * Cambia de vista. Si ya estamos en esa ruta, la vuelve a pintar.
 * @param {string} hash por ejemplo "#/" o "#/login"
 */
export function navegar(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}
