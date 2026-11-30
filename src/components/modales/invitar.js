/** Ventana "Invitar amigos": enlace personal reutilizable hasta que se renueve. */
import { t } from '../../i18n/index.js';
import { errMsg } from '../../lib/errores.js';
import { obtenerInvitacion, enlaceInvitacion } from '../../api/invitaciones.js';
import { openModal, toast } from '../ui.js';

export async function modalInvitar() {
  const puedeCompartir = typeof navigator.share === 'function';
  const modal = openModal(`
    <h2>${t('invite.title')}</h2>
    <p class="muted small">${t('invite.intro')}</p>
    <div class="inline-form">
      <input type="text" id="inv-link" readonly value="${t('common.loading')}">
      <button class="btn-primary btn-sm" id="inv-copiar" disabled>${t('invite.copy')}</button>
    </div>
    <p class="help">${t('invite.reusable')}</p>
    <div class="form-actions" style="justify-content:space-between;flex-wrap:wrap">
      <button class="btn-secondary btn-sm" id="inv-renovar" disabled>${t('invite.renew')}</button>
      <span style="display:flex;gap:.5rem">
        ${puedeCompartir ? `<button class="btn-secondary btn-sm" id="inv-compartir" disabled>${t('invite.share')}</button>` : ''}
        <button class="btn-secondary btn-sm" data-close>${t('common.close')}</button>
      </span>
    </div>`);

  const input = /** @type {HTMLInputElement} */ (modal.querySelector('#inv-link'));
  const btnCopiar = /** @type {HTMLButtonElement} */ (modal.querySelector('#inv-copiar'));
  const btnRenovar = /** @type {HTMLButtonElement} */ (modal.querySelector('#inv-renovar'));
  const btnCompartir = /** @type {HTMLButtonElement | null} */ (modal.querySelector('#inv-compartir'));
  const botones = [btnCopiar, btnRenovar, btnCompartir].filter((b) => b !== null);

  /** @param {boolean} regenerar */
  const cargar = async (regenerar) => {
    botones.forEach((b) => { b.disabled = true; });
    try {
      input.value = enlaceInvitacion(await obtenerInvitacion(regenerar));
      return true;
    } catch (err) {
      toast(errMsg(err), 'error');
      return false;
    } finally {
      botones.forEach((b) => { b.disabled = false; });
    }
  };

  input.addEventListener('focus', () => input.select());
  btnCopiar.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(input.value); }
    catch (_) { input.select(); document.execCommand('copy'); }
    toast(t('invite.copied'));
  });
  if (btnCompartir) btnCompartir.addEventListener('click', () => {
    navigator.share({ title: t('app.title'), text: t('invite.shareText'), url: input.value }).catch(() => {});
  });
  btnRenovar.addEventListener('click', async () => {
    if (!confirm(t('invite.confirmRenew'))) return;
    if (await cargar(true)) toast(t('invite.renewed'));
  });

  await cargar(false);
}
