// @ts-check
/** Utilidades de DOM: contenedores de la página, escapado de HTML y formularios. */
import { t } from '../i18n/index.js';

/** Contenedores fijos de index.html */
export const $app = /** @type {HTMLElement} */ (document.getElementById('app'));
export const $topbar = /** @type {HTMLElement} */ (document.getElementById('topbar'));
export const $modalRoot = /** @type {HTMLElement} */ (document.getElementById('modal-root'));
export const $toast = /** @type {HTMLElement} */ (document.getElementById('toast'));

/**
 * Escapa texto para insertarlo en HTML. USAR SIEMPRE con datos de usuario.
 * @param {unknown} s
 */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));

/** @param {string} [s] título de la pestaña del navegador */
export const setTitle = (s) => { document.title = s ? `${s} · ${t('app.title')}` : t('app.title'); };

/** HTML de "Cargando…" */
export const loading = () => `<div class="loading">${t('common.loading')}</div>`;

/**
 * Pone un botón en "ocupado" (deshabilitado y con otro texto) o lo restaura.
 * @param {HTMLButtonElement | null} btn
 * @param {boolean} busy
 * @param {string} [texto]
 */
export function setBusy(btn, busy, texto = t('common.wait')) {
  if (!btn) return;
  if (busy) { btn.dataset.txt = btn.textContent ?? ''; btn.textContent = texto; btn.disabled = true; }
  else { btn.textContent = btn.dataset.txt || btn.textContent; btn.disabled = false; }
}

/**
 * Muestra (o borra, con msg vacío) el error de un formulario (elemento .form-error).
 * @param {HTMLElement} form
 * @param {string} msg
 */
export function showFormError(form, msg) {
  const el = /** @type {HTMLElement} */ (form.querySelector('.form-error'));
  el.textContent = msg;
  el.hidden = !msg;
}
