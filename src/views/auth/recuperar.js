/** Pantalla "¿Has olvidado tu contraseña?" */
import { t } from '../../i18n/index.js';
import { setTitle, setBusy, showFormError } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { USERNAME_RE } from '../../lib/validacion.js';
import { pedirRecuperacion } from '../../api/correos.js';
import { tarjetaSimple } from './shell.js';

export function viewRecuperar() {
  setTitle(t('forgot.title'));
  tarjetaSimple(t('forgot.title'), `<form id="f-recuperar" novalidate>
    <p class="muted small">${t('forgot.intro')}</p>
    <label for="rc-user">${t('auth.username')}</label>
    <input id="rc-user" name="username" type="text" autocomplete="username" autocapitalize="none" required>
    <p class="form-error" hidden></p>
    <div id="rc-ok" class="inv-banner" hidden></div>
    <button class="btn-primary btn-block" style="margin-top:1.25rem">${t('forgot.send')}</button>
    <p class="help" style="margin-top:.75rem">${t('forgot.noEmail')}</p>
    <p class="small" style="text-align:center;margin:1rem 0 0"><a href="#/login">${t('forgot.back')}</a></p>
  </form>`);

  const f = /** @type {HTMLFormElement} */ (document.getElementById('f-recuperar'));
  const input = /** @type {HTMLInputElement} */ (f.elements.namedItem('username'));
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(f, '');
    const username = input.value.trim().toLowerCase();
    if (!USERNAME_RE.test(username)) return showFormError(f, t('auth.errUsername'));
    const btn = /** @type {HTMLButtonElement} */ (f.querySelector('button'));
    setBusy(btn, true, t('forgot.sending'));
    try {
      await pedirRecuperacion(username);
      const ok = /** @type {HTMLElement} */ (document.getElementById('rc-ok'));
      ok.textContent = t('forgot.done');
      ok.hidden = false;
    } catch (err) {
      showFormError(f, errMsg(err));
    } finally {
      setBusy(btn, false);
    }
  });
}
