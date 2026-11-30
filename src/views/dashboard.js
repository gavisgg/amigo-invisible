/** Pantalla principal: mis grupos y mis contactos. */
import { t } from '../i18n/index.js';
import { state } from '../core/state.js';
import { $app, esc, setTitle, loading, setBusy } from '../lib/dom.js';
import { ordenarGrupos } from '../lib/formato.js';
import { errMsg } from '../lib/errores.js';
import { listarGrupos, misGrupos, contarMiembros } from '../api/grupos.js';
import { misContactos, quitarContacto } from '../api/contactos.js';
import { toast, avatar, pantallaError } from '../components/ui.js';
import { tarjetaGrupo } from '../components/tarjetaGrupo.js';
import { modalCrearGrupo } from '../components/modales/crearGrupo.js';
import { modalInvitar } from '../components/modales/invitar.js';
import { revisarInvitacionPendiente } from '../components/modales/invitacionPendiente.js';

export async function viewDashboard() {
  setTitle(t('nav.myGroups'));
  $app.innerHTML = loading();
  const me = state.me;
  const [todos, mios, contactos] = await Promise.all([listarGrupos(), misGrupos(me.id), misContactos(me.id)]);
  // El admin puede ver todos los grupos: aquí solo los míos o los que he creado
  const grupos = ordenarGrupos(todos.filter((g) => mios.has(g.id) || g.created_by === me.id));
  const conteo = await contarMiembros(grupos.map((g) => g.id));

  $app.innerHTML = `
    <div class="page-head">
      <h1>${t('dash.hello', { name: esc(me.nombre) })}</h1>
      <div class="page-actions">
        <button class="btn-secondary" id="btn-invitar">${t('invite.button')}</button>
        <button class="btn-primary" id="btn-crear">${t('dash.createGroup')}</button>
      </div>
    </div>
    <div class="grid-main">
      <section>
        <div class="section-title"><h2>${t('nav.myGroups')}</h2><span class="muted small">${grupos.length}</span></div>
        ${grupos.length
          ? `<div class="groups-grid">${grupos.map((g) => tarjetaGrupo(g, conteo[g.id])).join('')}</div>`
          : `<div class="empty">${t('dash.noGroups')}</div>`}
      </section>
      <section class="card">
        <div class="section-title"><h2>${t('dash.contacts')}</h2><span class="muted small">${contactos.length}</span></div>
        ${contactos.length
          ? `<ul class="list">${contactos.map((c) => `<li>${avatar(c)}
              <div class="grow"><div class="name">${esc(c.nombre)}</div><div class="user-tag">@${esc(c.username)}</div></div>
              <button class="btn-danger btn-sm" data-quitar="${c.id}" title="${t('dash.removeContactTitle')}">${t('common.remove')}</button></li>`).join('')}</ul>`
          : `<p class="muted small">${t('dash.noContacts')}</p>`}
      </section>
    </div>`;

  const recargar = () => viewDashboard().catch(pantallaError);
  document.getElementById('btn-crear')?.addEventListener('click', () => modalCrearGrupo(contactos));
  document.getElementById('btn-invitar')?.addEventListener('click', () => modalInvitar());
  $app.querySelectorAll('[data-quitar]').forEach((el) => el.addEventListener('click', async () => {
    const b = /** @type {HTMLButtonElement} */ (el);
    setBusy(b, true, '…');
    try {
      await quitarContacto(me.id, b.dataset.quitar || '');
    } catch (err) {
      setBusy(b, false);
      return toast(errMsg(err), 'error');
    }
    toast(t('dash.contactRemoved'));
    recargar();
  }));

  revisarInvitacionPendiente(recargar);
}
