/**
 * Página de un grupo: a quién te ha tocado, información, chat, participantes,
 * consulta del sorteo (admin o creador) y panel de admin.
 * Cada parte está en su propio archivo de esta carpeta y recibe el mismo "contexto" (ctx).
 */
import { t } from '../../i18n/index.js';
import { state } from '../../core/state.js';
import { $app, esc, setTitle, loading } from '../../lib/dom.js';
import { fmtFecha, fmtDinero } from '../../lib/formato.js';
import { obtenerGrupo, miembrosDeGrupo, miAsignacion } from '../../api/grupos.js';
import { idsContactos } from '../../api/contactos.js';
import { ultimosMensajes } from '../../api/chat.js';
import { listarUsuarios } from '../../api/admin.js';
import { estadoFecha, pantallaError } from '../../components/ui.js';
import { participantesHtml, conectarParticipantes } from './participantes.js';
import { chatHtml, iniciarChat } from './chat.js';
import { consultaHtml, conectarConsulta } from './consultaSorteo.js';
import { panelAdminHtml, conectarPanelAdmin } from './panelAdmin.js';
import { modalEditarGrupo } from '../../components/modales/editarGrupo.js';

/** @param {string} id del grupo */
export async function viewGrupo(id) {
  $app.innerHTML = loading();
  const me = state.me;

  const g = await obtenerGrupo(id);
  if (!g) {
    setTitle(t('group.notFound'));
    $app.innerHTML = `<div class="card"><h2>${t('group.notFound')}</h2><p class="muted">${t('group.notFoundText')}</p><a href="#/">${t('group.back')}</a></div>`;
    return;
  }
  setTitle(g.nombre);

  const [miembros, asignacion, contactos, mensajes, todos] = await Promise.all([
    miembrosDeGrupo(id),
    miAsignacion(id, me.id), // solo MI asignación (también para el admin)
    idsContactos(me.id),
    ultimosMensajes(id),
    me.is_admin ? listarUsuarios() : Promise.resolve([]),
  ]);

  // Perfiles conocidos (para poner nombres): todos los usuarios si soy admin, si no los del grupo
  const perfiles = new Map();
  todos.forEach((p) => perfiles.set(p.id, p));
  miembros.forEach((p) => perfiles.set(p.id, p));
  perfiles.set(me.id, me);

  const ctx = {
    id, g, me, miembros, contactos, mensajes, perfiles,
    soyMiembro: miembros.some((m) => m.id === me.id),
    destinatario: asignacion ? perfiles.get(asignacion.receiver_id) : null,
    nombreDe: (/** @type {string | null} */ uid) => {
      if (!uid) return t('user.deleted');
      const p = perfiles.get(uid);
      return p ? p.nombre : t('user.former');
    },
  };
  const creador = g.created_by ? perfiles.get(g.created_by) : null;
  // El super admin y el creador pueden editar los datos del grupo (sin tocar el sorteo)
  const puedeEditar = me.is_admin || g.created_by === me.id;
  const recargar = () => viewGrupo(id).catch(pantallaError);

  $app.innerHTML = `
    <p><a href="#/">${t('group.backGroups')}</a></p>
    ${revealHtml(ctx)}
    <div class="grid-main">
      <div class="stack">
        <section class="card">
          <div style="display:flex;justify-content:space-between;gap:.5rem;align-items:start">
            <h1 style="font-size:1.5rem">${esc(g.nombre)}</h1>
            <div style="display:flex;gap:.5rem;align-items:center">${estadoFecha(g.fecha)}
              ${puedeEditar ? `<button class="btn-secondary btn-sm" id="btn-editar-grupo">${t('edit.button')}</button>` : ''}</div></div>
          ${creador ? `<div class="muted small">${t('group.createdBy', { name: esc(creador.nombre) })}</div>` : ''}
          <div class="info-grid">
            <div><b>${fmtFecha(g.fecha)}</b><span>${t('group.date')}</span></div>
            <div><b>${fmtDinero(g.limite_dinero)}</b><span>${t('group.limit')}</span></div>
            <div><b>${miembros.length}</b><span>${t('group.participants')}</span></div>
          </div>
          <div class="descripcion">${esc(g.descripcion) || `<span class="muted">${t('group.noDesc')}.</span>`}</div>
        </section>
        ${chatHtml(ctx)}
      </div>
      <div class="stack">
        ${participantesHtml(ctx)}
        ${consultaHtml(ctx)}
        ${panelAdminHtml(ctx)}
      </div>
    </div>`;

  conectarReveal();
  conectarParticipantes(ctx);
  iniciarChat(ctx);
  conectarConsulta(ctx);
  conectarPanelAdmin(ctx, recargar);
  document.getElementById('btn-editar-grupo')?.addEventListener('click', () => modalEditarGrupo(g, recargar));
}

/** Bloque superior: a quién te ha tocado (oculto hasta pulsar "Mostrar") */
function revealHtml(/** @type {any} */ ctx) {
  if (ctx.destinatario) {
    return `<div class="reveal">
      <div><div class="label">${t('group.youGiveTo')}</div>
        <div class="secret hidden" id="secreto">${esc(ctx.destinatario.nombre)} <span style="opacity:.8;font-size:1rem">@${esc(ctx.destinatario.username)}</span></div></div>
      <button class="btn-sm" id="btn-reveal">${t('group.show')}</button></div>`;
  }
  if (ctx.soyMiembro) {
    return `<div class="reveal neutral"><div><b>${t('group.noDraw')}</b>
      <div class="muted small">${t('srv.min3')}.</div></div></div>`;
  }
  return `<div class="reveal neutral"><div><b>${t('group.notMember')}</b>
    <div class="muted small">${t('group.viewingAsAdmin')}</div></div></div>`;
}

function conectarReveal() {
  const btn = document.getElementById('btn-reveal');
  btn?.addEventListener('click', () => {
    const oculto = document.getElementById('secreto')?.classList.toggle('hidden');
    btn.textContent = oculto ? t('group.show') : t('group.hide');
  });
}
