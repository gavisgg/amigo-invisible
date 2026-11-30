/** Pantalla "Iniciar sesión". */
import { t } from '../../i18n/index.js';
import { navegar } from '../../core/router.js';
import { esc, setTitle, setBusy, showFormError } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { iniciarSesion } from '../../api/auth.js';
import { authShell } from './shell.js';

/** @param {string} [mensaje] error a mostrar al abrir la pantalla */
export function viewLogin(mensaje = '') {
  setTitle(t('auth.login'));
  authShell('login', `<form id="f-login" novalidate>
    <label for="l-user">${t('auth.username')}</label>
    <input id="l-user" name="username" type="text" autocomplete="username" autocapitalize="none" required>
    <label for="l-pass">${t('auth.password')}</label>
    <input id="l-pass" name="password" type="password" autocomplete="current-password" required>
    <p class="form-error" ${mensaje ? '' : 'hidden'}>${esc(mensaje)}</p>
    <button class="btn-primary btn-block" style="margin-top:1.25rem">${t('auth.enter')}</button>
    <p class="small" style="text-align:center;margin:1rem 0 0"><a href="#/recuperar">${t('forgot.link')}</a></p>
  </form>`);

  const f = /** @type {HTMLFormElement} */ (document.getElementById('f-login'));
  const campo = (/** @type {string} */ n) => /** @type {HTMLInputElement} */ (f.elements.namedItem(n));
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = campo('username').value.trim().toLowerCase();
    const password = campo('password').value;
    if (!username || !password) return showFormError(f, t('auth.fillLogin'));
    const btn = /** @type {HTMLButtonElement} */ (f.querySelector('button'));
    setBusy(btn, true, t('auth.entering'));
    showFormError(f, '');
    try {
      await iniciarSesion(username, password);
    } catch (err) {
      setBusy(btn, false);
      return showFormError(f, errMsg(err));
    }
    setBusy(btn, false);
    navegar('#/');
  });
}
