/** Panel de administración del grupo (solo super admin): añadir, quitar, repetir sorteo, eliminar. */
import { t } from '../../i18n/index.js';
import { $app, esc, setBusy } from '../../lib/dom.js';
import { porNombre } from '../../lib/formato.js';
import { errMsg } from '../../lib/errores.js';
import { repetirSorteo, anadirMiembro, quitarMiembro, eliminarGrupo } from '../../api/admin.js';
import { toast } from '../../components/ui.js';

export function panelAdminHtml(/** @type {any} */ ctx) {
  if (!ctx.me.is_admin) return '';
  const { perfiles, miembros } = ctx;
  const noMiembros = [...perfiles.values()].filter((p) => !miembros.some((/** @type {any} */ m) => m.id === p.id)).sort(porNombre);
  return `<section class="card admin-card">
    <h2>${t('gadmin.title')}</h2>
    <h3 style="margin-top:1rem">${t('gadmin.addPerson')}</h3>
    ${noMiembros.length ? `<div class="inline-form"><select id="sel-add"><option value="">${t('gadmin.chooseUser')}</option>
      ${noMiembros.map((p) => `<option value="${p.id}">${esc(p.nombre)} (@${esc(p.username)})</option>`).join('')}</select>
      <button class="btn-primary btn-sm" id="btn-add">${t('gadmin.addRedraw')}</button></div>`
      : `<p class="muted small">${t('gadmin.allIn')}</p>`}
    <div class="admin-actions">
      <button class="btn-secondary" id="btn-resortear">${t('gadmin.redraw')}</button>
      <button class="btn-danger" id="btn-borrar-grupo">${t('gadmin.deleteGroup')}</button>
    </div>
    <p class="help">${t('gadmin.help')}</p>
  </section>`;
}

/**
 * @param {any} ctx  contexto de la página del grupo
 * @param {() => void} recargar  vuelve a pintar la página del grupo
 */
export function conectarPanelAdmin(ctx, recargar) {
  if (!ctx.me.is_admin) return;
  const { id, g, miembros, nombreDe } = ctx;

  /** Ejecuta una acción de admin con el botón "ocupado" y recarga si va bien */
  const accion = async (/** @type {HTMLButtonElement} */ btn, /** @type {() => Promise<void>} */ fn,
    /** @type {string} */ ok, /** @type {string} */ textoBusy) => {
    setBusy(btn, true, textoBusy);
    try {
      await fn();
    } catch (err) {
      setBusy(btn, false);
      return toast(errMsg(err), 'error');
    }
    toast(ok);
    recargar();
  };

  document.getElementById('btn-resortear')?.addEventListener('click', (e) => {
    if (!confirm(t('gadmin.confirmRedraw'))) return;
    accion(/** @type {HTMLButtonElement} */ (e.currentTarget), () => repetirSorteo(id), t('gadmin.redrawn'), t('create.drawing'));
  });

  document.getElementById('btn-borrar-grupo')?.addEventListener('click', async (e) => {
    if (!confirm(t('gadmin.confirmDelete', { name: g.nombre }))) return;
    const btn = /** @type {HTMLButtonElement} */ (e.currentTarget);
    setBusy(btn, true, t('gadmin.deleting'));
    try {
      await eliminarGrupo(id);
    } catch (err) {
      setBusy(btn, false);
      return toast(errMsg(err), 'error');
    }
    toast(t('gadmin.deleted'));
    location.hash = '#/admin';
  });

  document.getElementById('btn-add')?.addEventListener('click', (e) => {
    const uid = /** @type {HTMLSelectElement} */ (document.getElementById('sel-add')).value;
    if (!uid) return toast(t('gadmin.chooseFirst'), 'error');
    if (!confirm(t('gadmin.confirmAdd', { name: nombreDe(uid) }))) return;
    accion(/** @type {HTMLButtonElement} */ (e.currentTarget), () => anadirMiembro(id, uid), t('gadmin.added'), t('gadmin.adding'));
  });

  $app.querySelectorAll('[data-quitar-miembro]').forEach((el) => el.addEventListener('click', (e) => {
    const b = /** @type {HTMLButtonElement} */ (el);
    const uid = b.dataset.quitarMiembro || '';
    const aviso = miembros.length - 1 < 3 ? '\n\n' + t('gadmin.warnFew') : '';
    if (!confirm(t('gadmin.confirmRemove', { name: nombreDe(uid) }) + aviso)) return;
    accion(/** @type {HTMLButtonElement} */ (e.currentTarget), () => quitarMiembro(id, uid), t('gadmin.removed'), '…');
  }));
}
