/** Panel de super admin: usuarios (con su correo) y todos los grupos. */
import { t } from '../i18n/index.js';
import { state } from '../core/state.js';
import { $app, esc, setTitle, loading, setBusy } from '../lib/dom.js';
import { hoy, fmtDia, ordenarGrupos } from '../lib/formato.js';
import { errMsg } from '../lib/errores.js';
import { listarGrupos } from '../api/grupos.js';
import { listarUsuariosCompleto, listarMembresias, listarCorreos, eliminarUsuario } from '../api/admin.js';
import { toast, avatar, pantallaError } from '../components/ui.js';
import { tarjetaGrupo } from '../components/tarjetaGrupo.js';
import { modalCrearGrupo } from '../components/modales/crearGrupo.js';

export async function viewAdmin() {
  setTitle(t('nav.admin'));
  $app.innerHTML = loading();
  const me = state.me;
  const [usuarios, todos, membresias, listaCorreos] = await Promise.all([
    listarUsuariosCompleto(), listarGrupos(), listarMembresias(), listarCorreos(),
  ]);

  const correos = new Map(listaCorreos.map((e) => [e.user_id, e]));
  const celdaCorreo = (/** @type {string} */ uid) => {
    const e = correos.get(uid);
    if (!e) return `<span class="muted small">${t('email.none')}</span>`;
    return `${esc(e.email)} ${e.verificado ? `<span class="tag-ok" title="${t('email.verified')}">✓</span>`
      : `<span class="pill past">${t('email.unverified')}</span>`}`;
  };
  const grupos = ordenarGrupos(todos);
  /** @type {Record<string, number>} */ const porUsuario = {};
  /** @type {Record<string, number>} */ const porGrupo = {};
  membresias.forEach((r) => {
    porUsuario[r.user_id] = (porUsuario[r.user_id] || 0) + 1;
    porGrupo[r.group_id] = (porGrupo[r.group_id] || 0) + 1;
  });

  $app.innerHTML = `
    <div class="page-head"><h1>${t('admin.title')}</h1>
      <button class="btn-primary" id="btn-crear">${t('dash.createGroup')}</button></div>
    <div class="stats">
      <div class="stat"><b>${usuarios.length}</b><span>${t('admin.statUsers')}</span></div>
      <div class="stat"><b>${grupos.length}</b><span>${t('admin.statGroups')}</span></div>
      <div class="stat"><b>${grupos.filter((g) => g.fecha >= hoy()).length}</b><span>${t('admin.statActive')}</span></div>
    </div>
    <div class="stack">
      <section class="card">
        <div class="section-title"><h2>${t('admin.users')}</h2></div>
        <input type="search" id="buscar-user" placeholder="${t('admin.searchUser')}" style="margin-bottom:.5rem">
        <div class="table-wrap"><table>
          <thead><tr><th>${t('auth.name')}</th><th>${t('auth.username')}</th><th>${t('email.short')}</th><th>${t('admin.colRole')}</th>
            <th>${t('admin.statGroups')}</th><th>${t('admin.colJoined')}</th><th></th></tr></thead>
          <tbody>${usuarios.map((u) => `<tr data-q="${esc((u.nombre + ' ' + u.username).toLowerCase())}">
            <td><div style="display:flex;align-items:center;gap:.5rem">${avatar(u)} ${esc(u.nombre)}</div></td>
            <td class="user-tag">@${esc(u.username)}</td>
            <td class="small">${celdaCorreo(u.id)}</td>
            <td>${u.is_admin ? `<span class="pill admin">${t('admin.roleAdmin')}</span>` : t('auth.modeUser')}</td>
            <td>${porUsuario[u.id] || 0}</td>
            <td class="small muted">${fmtDia(u.created_at)}</td>
            <td style="text-align:right">${u.id === me.id ? `<span class="muted small">${t('common.you')}</span>`
              : `<button class="btn-danger btn-sm" data-borrar="${u.id}" data-nombre="${esc(u.nombre)}">${t('common.delete')}</button>`}</td>
          </tr>`).join('')}</tbody>
        </table></div>
      </section>
      <section>
        <div class="section-title"><h2>${t('admin.allGroups')}</h2><span class="muted small">${grupos.length}</span></div>
        ${grupos.length ? `<div class="groups-grid">${grupos.map((g) => tarjetaGrupo(g, porGrupo[g.id])).join('')}</div>`
          : `<div class="empty">${t('admin.noGroups')}</div>`}
      </section>
    </div>`;

  document.getElementById('btn-crear')?.addEventListener('click', () => modalCrearGrupo([]));
  const buscar = /** @type {HTMLInputElement} */ (document.getElementById('buscar-user'));
  buscar.addEventListener('input', () => {
    const q = buscar.value.trim().toLowerCase();
    $app.querySelectorAll('tbody tr').forEach((el) => {
      const tr = /** @type {HTMLElement} */ (el);
      tr.hidden = Boolean(q) && !(tr.dataset.q || '').includes(q);
    });
  });
  $app.querySelectorAll('[data-borrar]').forEach((el) => el.addEventListener('click', async () => {
    const b = /** @type {HTMLButtonElement} */ (el);
    if (!confirm(t('admin.confirmDeleteUser', { name: b.dataset.nombre || '' }))) return;
    setBusy(b, true, '…');
    try {
      await eliminarUsuario(b.dataset.borrar || '');
    } catch (err) {
      setBusy(b, false);
      return toast(errMsg(err), 'error');
    }
    toast(t('admin.userDeleted'));
    viewAdmin().catch(pantallaError);
  }));
}
