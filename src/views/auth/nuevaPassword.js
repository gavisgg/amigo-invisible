/** Pantalla "Elige tu nueva contraseña" (se llega desde el enlace del correo de recuperación). */
import { t } from '../../i18n/index.js';
import { state } from '../../core/state.js';
import { navegar } from '../../core/router.js';
import { setTitle, setBusy, showFormError } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { PASSWORD_MIN } from '../../lib/validacion.js';
import { cambiarPassword } from '../../api/auth.js';
import { toast } from '../../components/ui.js';
import { tarjetaSimple } from './shell.js';

export function viewNuevaPassword() {
  setTitle(t('newpass.title'));
  if (!state.session || state.enlaceCaducado) {
    state.enlaceCaducado = false;
    tarjetaSimple(t('newpass.title'), `<p class="form-error">${t('newpass.expired')}</p>
      <a href="#/recuperar" class="btn btn-primary btn-block" style="margin-top:1rem;text-align:center">${t('forgot.title')}</a>`);
    return;
  }
  tarjetaSimple(t('newpass.title'), `<form id="f-newpass" novalidate>
    <label for="np-pass">${t('auth.password')}</label>
    <input id="np-pass" name="password" type="password" autocomplete="new-password" required>
    <div class="help">${t('auth.passwordHelp')}</div>
    <label for="np-pass2">${t('auth.password2')}</label>
    <input id="np-pass2" name="password2" type="password" autocomplete="new-password" required>
    <p class="form-error" hidden></p>
    <button class="btn-primary btn-block" style="margin-top:1.25rem">${t('newpass.save')}</button>
  </form>`);

  const f = /** @type {HTMLFormElement} */ (document.getElementById('f-newpass'));
  const campo = (/** @type {string} */ n) => /** @type {HTMLInputElement} */ (f.elements.namedItem(n));
  campo('password').focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(f, '');
    const password = campo('password').value;
    if (password.length < PASSWORD_MIN) return showFormError(f, t('auth.errPassLen'));
    if (password !== campo('password2').value) return showFormError(f, t('auth.errPassMatch'));
    const btn = /** @type {HTMLButtonElement} */ (f.querySelector('button'));
    setBusy(btn, true);
    try {
      await cambiarPassword(password);
    } catch (err) {
      setBusy(btn, false);
      return showFormError(f, errMsg(err));
    }
    setBusy(btn, false);
    toast(t('newpass.done'));
    navegar('#/');
  });
}
