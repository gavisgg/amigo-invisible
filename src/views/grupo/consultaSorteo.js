/**
 * Tarjeta "Consultar sorteo" (solo super admin o creador del grupo).
 * Cada consulta se pide al servidor en el momento y solo devuelve lo pedido: sin spoilers.
 */
import { t, locale } from '../../i18n/index.js';
import { $app, esc, setBusy } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { consultarSorteo } from '../../api/grupos.js';
import { toast } from '../../components/ui.js';

/** ¿Puede este usuario consultar el sorteo del grupo? */
export const puedeConsultar = (/** @type {any} */ ctx) => ctx.me.is_admin || ctx.g.created_by === ctx.me.id;

export function consultaHtml(/** @type {any} */ ctx) {
  if (!puedeConsultar(ctx)) return '';
  const haySorteo = ctx.miembros.length >= 3;
  const dis = haySorteo ? '' : 'disabled';
  const opciones = ctx.miembros.map((/** @type {any} */ m) =>
    `<option value="${m.id}" data-q="${esc((m.nombre + ' ' + m.username).toLowerCase())}">${esc(m.nombre)} (@${esc(m.username)})</option>`).join('');
  const bloque = (/** @type {string} */ modo, /** @type {string} */ titulo) => `
    <div class="consulta" data-modo="${modo}">
      <h3>${titulo}</h3>
      <input type="search" class="consulta-filtro" placeholder="${t('common.search')}" ${dis}>
      <div class="inline-form">
        <select class="consulta-sel" ${dis}><option value="">${t('gadmin.chooseUser')}</option>${opciones}</select>
        <button class="btn-primary btn-sm consulta-btn" ${dis}>${t('consulta.btn')}</button>
      </div>
      <div class="consulta-res" hidden></div>
    </div>`;
  return `<section class="card consulta-card">
    <h2>${t('consulta.title')}</h2>
    <p class="help">${haySorteo ? t('consulta.help') : t('gadmin.noDraw')}</p>
    ${bloque('regala', t('consulta.gives'))}
    ${bloque('recibe', t('consulta.receives'))}
    <div class="admin-actions"><button class="btn-secondary" id="btn-tabla" ${dis}>${t('consulta.showAll')}</button></div>
    <div class="consulta-res" id="tabla-res" hidden></div>
  </section>`;
}

export function conectarConsulta(/** @type {any} */ ctx) {
  if (!puedeConsultar(ctx)) return;
  const { id, perfiles, nombreDe } = ctx;

  const persona = (/** @type {string} */ uid) => {
    const p = perfiles.get(uid);
    return p ? `<b>${esc(p.nombre)}</b> <span class="user-tag">@${esc(p.username)}</span>` : `<b>${esc(nombreDe(uid))}</b>`;
  };
  const pareja = (/** @type {any} */ a) =>
    `<div class="pareja"><span>${persona(a.giver_id)}</span><span class="flecha">🎁→</span><span>${persona(a.receiver_id)}</span></div>`;
  // Al ocultar se borra del DOM, no solo se esconde
  const mostrar = (/** @type {HTMLElement} */ res, /** @type {string} */ html) => {
    res.innerHTML = `${html}<button class="btn-secondary btn-sm consulta-ocultar">${t('group.hide')}</button>`;
    res.hidden = false;
    res.querySelector('.consulta-ocultar')?.addEventListener('click', () => { res.hidden = true; res.innerHTML = ''; });
  };

  // ¿A quién le regala…? / ¿Quién le regala a…?
  $app.querySelectorAll('.consulta').forEach((el) => {
    const box = /** @type {HTMLElement} */ (el);
    const filtro = /** @type {HTMLInputElement} */ (box.querySelector('.consulta-filtro'));
    const sel = /** @type {HTMLSelectElement} */ (box.querySelector('.consulta-sel'));
    const btn = /** @type {HTMLButtonElement} */ (box.querySelector('.consulta-btn'));
    const res = /** @type {HTMLElement} */ (box.querySelector('.consulta-res'));
    filtro.addEventListener('input', () => {
      const q = filtro.value.trim().toLowerCase();
      /** @type {HTMLOptionElement | null} */
      let primera = null;
      [...sel.options].forEach((o) => {
        if (!o.value) return;
        const visible = !q || (o.dataset.q || '').includes(q);
        o.hidden = !visible;
        if (visible && !primera) primera = o;
      });
      const actual = sel.selectedOptions[0];
      if (q && primera && (!actual || !actual.value || actual.hidden)) sel.value = /** @type {HTMLOptionElement} */ (primera).value;
    });
    btn.addEventListener('click', async () => {
      const uid = sel.value;
      if (!uid) return toast(t('gadmin.chooseFirst'), 'error');
      setBusy(btn, true, '…');
      try {
        const data = await consultarSorteo(id, uid, /** @type {'regala' | 'recibe'} */ (box.dataset.modo));
        mostrar(res, data.length ? data.map(pareja).join('') : `<p class="muted small">${t('consulta.none')}</p>`);
      } catch (err) {
        toast(errMsg(err), 'error');
      } finally {
        setBusy(btn, false);
      }
    });
  });

  // Tabla completa (con confirmación)
  const btnTabla = /** @type {HTMLButtonElement} */ (document.getElementById('btn-tabla'));
  btnTabla.addEventListener('click', async () => {
    if (!confirm(t('consulta.confirmAll'))) return;
    setBusy(btnTabla, true, '…');
    try {
      const data = await consultarSorteo(id, null, 'todo');
      const nom = (/** @type {string} */ uid) => (perfiles.get(uid)?.nombre || '');
      const filas = data.slice().sort((x, y) => nom(x.giver_id).localeCompare(nom(y.giver_id), locale()));
      mostrar(/** @type {HTMLElement} */ (document.getElementById('tabla-res')), `<h3>${t('gadmin.who')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${t('gadmin.gives')}</th><th></th><th>${t('gadmin.to')}</th></tr></thead><tbody>
        ${filas.map((a) => `<tr><td>${persona(a.giver_id)}</td><td>🎁→</td><td>${persona(a.receiver_id)}</td></tr>`).join('')}
        </tbody></table></div>`);
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(btnTabla, false);
    }
  });
}
