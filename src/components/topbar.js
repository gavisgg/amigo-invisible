/** Barra superior: navegación, mi cuenta, idioma, cerrar sesión y franja del correo. */
import { t } from '../i18n/index.js';
import { state } from '../core/state.js';
import { navegar } from '../core/router.js';
import { $topbar, esc } from '../lib/dom.js';
import { cerrarSesion } from '../api/auth.js';
import { selectorIdioma } from './selectorIdioma.js';
import { bannerCorreo, conectarBannerCorreo } from './bannerCorreo.js';
import { modalMiCorreo } from './modales/miCorreo.js';

/** Pinta la barra (o la oculta si no hay sesión) */
export function renderTopbar() {
  if (!state.me) { $topbar.hidden = true; $topbar.innerHTML = ''; return; }
  const h = location.hash || '#/';
  const me = state.me;
  $topbar.hidden = false;
  $topbar.innerHTML = `<div class="topbar-inner">
    <a class="brand" href="#/">🎁 ${t('app.title')}</a>
    <nav class="nav">
      <a href="#/" class="${!h.startsWith('#/admin') ? 'active' : ''}">${t('nav.myGroups')}</a>
      ${me.is_admin ? `<a href="#/admin" class="${h.startsWith('#/admin') ? 'active' : ''}">${t('nav.admin')}</a>` : ''}
      <button class="who who-btn" id="btn-cuenta" title="${t('email.modalTitle')}">${esc(me.nombre)} · @${esc(me.username)}${me.is_admin ? ' <span class="pill admin">admin</span>' : ''}</button>
      ${selectorIdioma()}
      <button class="btn-secondary btn-sm" id="btn-logout">${t('nav.logout')}</button>
    </nav></div>
    ${bannerCorreo()}`;

  // Tras guardar el correo se vuelve a pintar la barra (para actualizar la franja)
  const abrirMiCorreo = () => modalMiCorreo(renderTopbar);

  $topbar.querySelector('#btn-logout')?.addEventListener('click', async () => {
    await cerrarSesion();
    navegar('#/login');
  });
  $topbar.querySelector('#btn-cuenta')?.addEventListener('click', abrirMiCorreo);
  conectarBannerCorreo($topbar, abrirMiCorreo);
}
