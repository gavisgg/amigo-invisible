/** Marcos comunes de las pantallas sin sesión (inicio de sesión, registro, correo…). */
import { t } from '../../i18n/index.js';
import { $app, esc } from '../../lib/dom.js';
import { invPendiente, infoInvitacion } from '../../api/invitaciones.js';
import { selectorIdioma } from '../../components/selectorIdioma.js';

/**
 * Marco con pestañas "Iniciar sesión" / "Registrarse" y el aviso de invitación.
 * @param {'login' | 'registro'} tab
 * @param {string} inner  HTML del formulario
 */
export function authShell(tab, inner) {
  $app.innerHTML = `<section class="auth">
    <div class="auth-lang">${selectorIdioma()}</div>
    <div class="auth-hero"><div class="logo">🎁</div><h1>${t('app.title')}</h1>
      <p class="muted">${t('app.tagline')}</p></div>
    <div class="card">
      <div class="tabs">
        <a href="#/login" class="tab ${tab === 'login' ? 'active' : ''}">${t('auth.login')}</a>
        <a href="#/registro" class="tab ${tab === 'registro' ? 'active' : ''}">${t('auth.register')}</a>
      </div>
      <div id="inv-banner"></div>
      ${inner}
    </div></section>`;
  pintarBannerInvitacion(tab);
}

/**
 * Tarjeta sencilla centrada (para pantallas sin sesión que no son login/registro).
 * @param {string} titulo @param {string} cuerpo HTML
 */
export function tarjetaSimple(titulo, cuerpo) {
  $app.innerHTML = `<section class="auth">
    <div class="auth-lang">${selectorIdioma()}</div>
    <div class="auth-hero"><div class="logo">🎁</div><h1>${t('app.title')}</h1></div>
    <div class="card"><h2>${titulo}</h2>${cuerpo}</div></section>`;
}

/** Aviso "X te ha invitado" si se ha llegado con un enlace de invitación */
async function pintarBannerInvitacion(/** @type {'login' | 'registro'} */ tab) {
  const code = invPendiente.get();
  const box = document.getElementById('inv-banner');
  if (!code || !box) return;
  try {
    const inv = await infoInvitacion(code);
    if (!document.body.contains(box)) return;
    if (!inv) {
      invPendiente.clear();
      box.innerHTML = `<div class="inv-banner invalid">${t('invite.invalid')}</div>`;
      return;
    }
    const name = `${esc(inv.nombre)} (@${esc(inv.username)})`;
    box.innerHTML = `<div class="inv-banner">${t(tab === 'login' ? 'invite.bannerLogin' : 'invite.bannerRegister', { name })}</div>`;
  } catch (_) { /* sin aviso si falla: el registro funciona igual */ }
}
