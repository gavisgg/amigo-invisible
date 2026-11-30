/**
 * Botón 👁️ para mostrar u ocultar la contraseña en TODOS los campos de contraseña de la app.
 * Se aplica solo: vigila la página y añade el ojo a cada <input type="password"> nuevo.
 * Por defecto la contraseña está oculta.
 *
 * El ojo es un <span role="button"> (y no un <button>) para no interferir con las vistas
 * que localizan su botón de enviar con form.querySelector('button').
 */
import { t } from '../i18n/index.js';

/** @param {HTMLInputElement} input */
function anadirOjo(input) {
  if (input.dataset.ojo) return;
  input.dataset.ojo = '1';

  const envoltura = document.createElement('div');
  envoltura.className = 'password-wrap';
  input.parentNode?.insertBefore(envoltura, input);
  envoltura.appendChild(input);

  const ojo = document.createElement('span');
  ojo.className = 'password-ojo';
  ojo.setAttribute('role', 'button');
  ojo.tabIndex = 0;

  const pintar = () => {
    const visible = input.type === 'text';
    const texto = t(visible ? 'common.hidePassword' : 'common.showPassword');
    ojo.textContent = visible ? '🙈' : '👁️';
    ojo.title = texto;
    ojo.setAttribute('aria-label', texto);
    ojo.setAttribute('aria-pressed', String(visible));
  };
  const alternar = () => {
    input.type = input.type === 'password' ? 'text' : 'password';
    pintar();
    input.focus();
  };

  ojo.addEventListener('click', alternar);
  ojo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(); }
  });
  pintar();
  envoltura.appendChild(ojo);
}

const revisar = () =>
  document.querySelectorAll('input[type=password]:not([data-ojo])')
    .forEach((el) => anadirOjo(/** @type {HTMLInputElement} */ (el)));

new MutationObserver(revisar).observe(document.body, { childList: true, subtree: true });
revisar();
