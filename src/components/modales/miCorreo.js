/** Ventana "Mi correo": ver estado, registrar o cambiar el correo. */
import { t } from '../../i18n/index.js';
import { state } from '../../core/state.js';
import { esc, setBusy, showFormError } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { EMAIL_RE } from '../../lib/validacion.js';
import { guardarEmail, enviarConfirmacion } from '../../api/correos.js';
import { openModal, closeModal, toast } from '../ui.js';

/** @param {() => void} alGuardar  se llama al terminar (por ejemplo, para repintar la barra superior) */
export function modalMiCorreo(alGuardar) {
  const e = state.email;
  const estado = !e ? `<span class="muted">${t('email.none')}</span>`
    : `<b>${esc(e.email)}</b> ${e.verificado ? `<span class="tag-ok">${t('email.verified')}</span>` : `<span class="pill past">${t('email.unverified')}</span>`}`;
  const modal = openModal(`
    <h2>${t('email.modalTitle')}</h2>
    <p class="small">${t('email.current')}: ${estado}</p>
    <form id="f-email" novalidate>
      <label for="m-email">${t('email.label')}</label>
      <input id="m-email" name="email" type="email" maxlength="254" autocomplete="email" value="${e ? esc(e.email) : ''}" required>
      <div class="help">${t('email.help')}</div>
      <p class="form-error" hidden></p>
      <div class="form-actions">
        <button type="button" class="btn-secondary" data-close>${t('common.cancel')}</button>
        <button type="submit" class="btn-primary">${t('email.save')}</button>
      </div>
    </form>`);
  const f = /** @type {HTMLFormElement} */ (modal.querySelector('#f-email'));
  const input = /** @type {HTMLInputElement} */ (f.elements.namedItem('email'));
  input.focus();
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    showFormError(f, '');
    const email = input.value.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return showFormError(f, t('email.errInvalid'));
    const btn = /** @type {HTMLButtonElement} */ (f.querySelector('button[type=submit]'));
    setBusy(btn, true);
    try {
      await guardarEmail(email);
    } catch (err) {
      setBusy(btn, false);
      return showFormError(f, errMsg(err));
    }
    if (state.email && !state.email.verificado) {
      try { await enviarConfirmacion(); toast(t('email.sent', { email })); }
      catch (err) { toast(t('email.sendFailed', { msg: errMsg(err) }), 'error'); }
    }
    closeModal();
    alGuardar();
  });
}
