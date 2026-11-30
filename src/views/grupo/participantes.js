/** Lista de participantes del grupo (con "Agregar a contactos" y, para el admin, "Quitar"). */
import { t } from '../../i18n/index.js';
import { $app, esc, setBusy } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { agregarContacto } from '../../api/contactos.js';
import { toast, avatar } from '../../components/ui.js';

/**
 * @param {any} ctx  contexto de la página del grupo (ver views/grupo/index.js)
 */
export function participantesHtml(ctx) {
  const { me, miembros, contactos, soyMiembro } = ctx;
  const filas = miembros.map((/** @type {any} */ m) => {
    let accion = '';
    if (m.id === me.id) accion = `<span class="pill">${t('common.you')}</span>`;
    else if (contactos.has(m.id)) accion = `<span class="tag-ok">${t('group.contact')}</span>`;
    else if (soyMiembro) accion = `<button class="btn-secondary btn-sm" data-agregar="${m.id}">${t('group.addContact')}</button>`;
    const quitar = me.is_admin ? `<button class="btn-danger btn-sm" data-quitar-miembro="${m.id}" title="${t('group.removeFromGroup')}">${t('common.remove')}</button>` : '';
    return `<li>${avatar(m)}<div class="grow"><div class="name">${esc(m.nombre)}</div>
      <div class="user-tag">@${esc(m.username)}</div></div>${accion}${quitar}</li>`;
  }).join('');
  return `<section class="card">
    <div class="section-title"><h2>${t('group.participants')}</h2><span class="muted small">${miembros.length}</span></div>
    <ul class="list">${filas}</ul>
  </section>`;
}

/** Conecta los botones "Agregar a contactos" (los de "Quitar" los conecta el panel de admin) */
export function conectarParticipantes(/** @type {any} */ ctx) {
  $app.querySelectorAll('[data-agregar]').forEach((el) => el.addEventListener('click', async () => {
    const b = /** @type {HTMLButtonElement} */ (el);
    setBusy(b, true, '…');
    try {
      await agregarContacto(ctx.me.id, b.dataset.agregar || '');
    } catch (err) {
      setBusy(b, false);
      return toast(errMsg(err), 'error');
    }
    b.outerHTML = `<span class="tag-ok">${t('group.contact')}</span>`;
    toast(t('group.contactAdded'));
  }));
}
