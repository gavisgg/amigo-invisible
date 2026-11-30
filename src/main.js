/**
 * Arranque de la app.
 * El orden de los imports importa: core/supabase.js lee antes el enlace inicial
 * (recuperar contraseña) porque Supabase limpia la URL al crearse.
 */
import { vieneDeRecuperacion, errorEnlace, hashInicial } from './core/enlaceInicial.js';
import { state } from './core/state.js';
import { iniciarRouter, route } from './core/router.js';
import { setLang } from './i18n/index.js';
import { $app, loading } from './lib/dom.js';
import { obtenerSesion, escucharSesion } from './api/auth.js';
import { resolverRuta } from './rutas.js';
import './components/verPassword.js'; // 👁️ en todos los campos de contraseña

// Al cambiar el idioma (cualquier desplegable .lang-select) se vuelve a pintar la vista actual
document.addEventListener('change', (e) => {
  const el = /** @type {HTMLSelectElement} */ (e.target);
  if (!el.classList || !el.classList.contains('lang-select')) return;
  setLang(el.value);
  route();
});

escucharSesion();
iniciarRouter(resolverRuta);

$app.innerHTML = loading();
state.session = await obtenerSesion();

if (state.session && (vieneDeRecuperacion || state.recuperando)) {
  // Llegada desde el enlace de "recuperar contraseña"
  history.replaceState(null, '', '#/nueva-password');
} else if (errorEnlace && /[#&]error/.test(hashInicial)) {
  // Enlace de recuperación caducado o ya usado
  state.enlaceCaducado = true;
  history.replaceState(null, '', '#/nueva-password');
}
route();
