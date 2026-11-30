/** Piezas básicas de interfaz: aviso flotante (toast), ventana modal, avatar, estado de la fecha, pantalla de error. */
import { t } from '../i18n/index.js';
import { $app, $modalRoot, $toast, esc } from '../lib/dom.js';
import { diasHasta } from '../lib/formato.js';
import { errMsg } from '../lib/errores.js';

// ---------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------
/** @type {ReturnType<typeof setTimeout> | undefined} */
let toastTimer;

/** @param {string} msg @param {'ok' | 'error'} [tipo] */
export function toast(msg, tipo = 'ok') {
  $toast.textContent = msg;
  $toast.className = 'toast' + (tipo === 'error' ? ' error' : '');
  $toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $toast.hidden = true; }, 4000);
}

// ---------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------
/**
 * Abre una ventana modal con ese HTML. Los botones con [data-close] la cierran.
 * @param {string} html
 * @returns {HTMLElement} el elemento .modal
 */
export function openModal(html) {
  $modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const backdrop = /** @type {HTMLElement} */ ($modalRoot.firstElementChild);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) closeModal(); });
  backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
  return /** @type {HTMLElement} */ (backdrop.querySelector('.modal'));
}

export function closeModal() { $modalRoot.innerHTML = ''; }

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// ---------------------------------------------------------------------
// Avatar y estado de la fecha
// ---------------------------------------------------------------------
const COLORES = ['#b8322a', '#1f7a57', '#2f5d9e', '#8a4fb0', '#c27a13', '#13808a', '#a33e72', '#5a6b2a'];

/** Círculo de color con la inicial (el color depende del username) */
export function avatar(/** @type {{ username?: string, nombre?: string } | null} */ p) {
  const s = (p && p.username) || '?';
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const ini = ((p && p.nombre) || s).trim().charAt(0).toUpperCase();
  return `<span class="avatar" style="background:${COLORES[h % COLORES.length]}">${esc(ini)}</span>`;
}

/** Etiqueta "Faltan N días" / "¡Mañana!" / "¡Es hoy!" / "Finalizado" */
export function estadoFecha(/** @type {string} */ fecha) {
  const d = diasHasta(fecha);
  if (d > 1) return `<span class="pill">${t('date.days', { n: d })}</span>`;
  if (d === 1) return `<span class="pill">${t('date.tomorrow')}</span>`;
  if (d === 0) return `<span class="pill today">${t('date.today')}</span>`;
  return `<span class="pill past">${t('date.past')}</span>`;
}

// ---------------------------------------------------------------------
// Pantalla de error
// ---------------------------------------------------------------------
/** Sustituye la vista por un mensaje de error con enlace al inicio */
export function pantallaError(/** @type {any} */ e) {
  $app.innerHTML = `<div class="card"><h2>${t('common.errorTitle')}</h2><p class="muted">${esc(errMsg(e))}</p>
    <a href="#/" class="btn btn-secondary">${t('common.backHome')}</a></div>`;
}
