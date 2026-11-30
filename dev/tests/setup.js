/**
 * Se ejecuta antes de cada archivo de tests.
 * Prepara lo que en la web real cargan index.html, config.js y vendor/supabase.js.
 * ⚠️ Supabase está SIMULADO: los tests nunca se conectan a ningún servidor.
 */

// Contenedores de index.html (lib/dom.js los busca al cargarse)
document.body.innerHTML = `
  <header id="topbar" hidden></header>
  <main id="app"></main>
  <div id="modal-root"></div>
  <div id="toast" hidden></div>`;

// config.js falso (nunca el real)
window.APP_CONFIG = {
  SUPABASE_URL: 'https://test.invalid',
  SUPABASE_KEY: 'clave-de-prueba',
  EMAIL_DOMAIN: 'amigo-invisible.local',
};

// Cliente de Supabase simulado: cualquier llamada devuelve una respuesta vacía.
// Si un test llegara a usarlo sin querer, no saldría nada a Internet.
const respuestaVacia = Promise.resolve({ data: null, error: null });
const consulta = new Proxy(function () {}, {
  get: (_t, prop) => (prop === 'then' ? respuestaVacia.then.bind(respuestaVacia) : consulta),
  apply: () => consulta,
});
window.supabase = {
  createClient: () => ({
    from: () => consulta,
    rpc: () => respuestaVacia,
    channel: () => consulta,
    removeChannel: () => {},
    functions: { invoke: () => respuestaVacia },
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: () => respuestaVacia,
      signUp: () => respuestaVacia,
      signOut: () => Promise.resolve({ error: null }),
      updateUser: () => respuestaVacia,
    },
  }),
};

// Idioma por defecto en cada archivo de tests
localStorage.clear();
