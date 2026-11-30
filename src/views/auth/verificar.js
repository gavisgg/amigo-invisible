/** Pantalla del enlace de confirmación del correo: #/verificar?token=... (con o sin sesión). */
import { t } from '../../i18n/index.js';
import { state } from '../../core/state.js';
import { $app, esc, setTitle } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { confirmarEmail } from '../../api/correos.js';
import { renderTopbar } from '../../components/topbar.js';
import { tarjetaSimple } from './shell.js';

/** @param {string | null} token */
export async function viewVerificar(token) {
  setTitle(t('verify.title'));
  const destino = state.session ? '#/' : '#/login';
  const pintar = (/** @type {string} */ html) => {
    const cuerpo = `${html}<a href="${destino}" class="btn btn-primary btn-block" style="margin-top:1rem;text-align:center">${t('verify.continue')}</a>`;
    if (state.session) $app.innerHTML = `<div class="card" style="max-width:480px;margin:2rem auto"><h2>${t('verify.title')}</h2>${cuerpo}</div>`;
    else tarjetaSimple(t('verify.title'), cuerpo);
  };
  pintar(`<p class="muted">${t('verify.checking')}</p>`);
  try {
    await confirmarEmail(token || '');
  } catch (err) {
    return pintar(`<p class="form-error">${esc(errMsg(err))}</p>`);
  }
  if (state.session) renderTopbar();
  pintar(`<p>${t('verify.ok')}</p>`);
}
