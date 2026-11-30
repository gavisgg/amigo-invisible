/** Franja bajo la barra superior: "IMPORTANTE: REGISTRA UN CORREO" o "Confirma tu correo". */
import { t } from '../i18n/index.js';
import { state } from '../core/state.js';
import { esc, setBusy } from '../lib/dom.js';
import { errMsg } from '../lib/errores.js';
import { enviarConfirmacion } from '../api/correos.js';
import { toast } from './ui.js';

/** HTML de la franja (vacío si el correo ya está confirmado) */
export function bannerCorreo() {
  if (!state.email) {
    return `<div class="email-banner missing"><div class="email-banner-inner">
      <span>${t('email.bannerMissing')}</span>
      <button class="btn-primary btn-sm" data-email-accion="registrar">${t('email.add')}</button></div></div>`;
  }
  if (!state.email.verificado) {
    return `<div class="email-banner"><div class="email-banner-inner">
      <span>${t('email.bannerUnverified', { email: `<b>${esc(state.email.email)}</b>` })}</span>
      <span class="email-banner-actions">
        <button class="btn-secondary btn-sm" data-email-accion="reenviar">${t('email.resend')}</button>
        <button class="btn-secondary btn-sm" data-email-accion="cambiar">${t('email.change')}</button>
      </span></div></div>`;
  }
  return '';
}

/**
 * Conecta los botones de la franja.
 * @param {HTMLElement} raiz  elemento que contiene la franja
 * @param {() => void} abrirMiCorreo  abre la ventana "Mi correo" (registrar o cambiar)
 */
export function conectarBannerCorreo(raiz, abrirMiCorreo) {
  raiz.querySelectorAll('[data-email-accion]').forEach((el) => el.addEventListener('click', async () => {
    const b = /** @type {HTMLButtonElement} */ (el);
    if (b.dataset.emailAccion !== 'reenviar') return abrirMiCorreo();
    setBusy(b, true, '…');
    try {
      await enviarConfirmacion();
      toast(t('email.sent', { email: state.email ? state.email.email : '' }));
    } catch (e) { toast(errMsg(e), 'error'); }
    setBusy(b, false);
  }));
}
