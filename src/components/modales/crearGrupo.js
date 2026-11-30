/** Ventana "Crear grupo". Usuario normal: con sus contactos. Super admin: con cualquier usuario. */
import { t } from '../../i18n/index.js';
import { state } from '../../core/state.js';
import { esc, setBusy, showFormError } from '../../lib/dom.js';
import { hoy } from '../../lib/formato.js';
import { errMsg } from '../../lib/errores.js';
import { crearGrupo } from '../../api/grupos.js';
import { listarUsuarios } from '../../api/admin.js';
import { openModal, closeModal, toast, avatar } from '../ui.js';

/** @param {{ id: string, username: string, nombre: string }[]} contactos  candidatos para un usuario normal */
export async function modalCrearGrupo(contactos) {
  const me = state.me;
  let candidatos = contactos;
  if (me.is_admin) {
    try {
      candidatos = (await listarUsuarios()).filter((p) => p.id !== me.id);
    } catch (err) {
      return toast(errMsg(err), 'error');
    }
  }

  const sinCandidatos = !candidatos.length;
  const modal = openModal(`
    <h2>${t('create.title')}</h2>
    <p class="muted small">${t('create.intro')}</p>
    <form id="f-grupo" novalidate>
      <label for="g-nombre">${t('create.name')}</label>
      <input id="g-nombre" name="nombre" type="text" maxlength="80" placeholder="${t('create.namePh')}" required>
      <label for="g-desc">${t('create.desc')}</label>
      <textarea id="g-desc" name="descripcion" maxlength="2000" placeholder="${t('create.descPh')}"></textarea>
      <div class="row">
        <div><label for="g-lim">${t('create.limit')}</label>
          <input id="g-lim" name="limite" type="number" min="1" step="0.01" placeholder="20" required></div>
        <div><label for="g-fecha">${t('create.date')}</label>
          <input id="g-fecha" name="fecha" type="date" min="${hoy()}" required></div>
      </div>
      <label>${me.is_admin ? t('create.participantsAll') : t('create.participantsContacts')}</label>
      ${me.is_admin ? `<label class="check-inline"><input type="checkbox" name="incluirme" checked> ${t('create.includeMe')}</label>` : `<div class="help">${t('create.autoMe')}</div>`}
      ${sinCandidatos
        ? `<div class="empty small">${me.is_admin ? t('create.noUsers') : t('create.noContacts')}</div>`
        : `<input type="search" id="g-buscar" placeholder="${t('common.search')}" style="margin-top:.5rem">
           <div class="pick-list">${candidatos.map((c) => `<label data-q="${esc((c.nombre + ' ' + c.username).toLowerCase())}">
             <input type="checkbox" name="miembro" value="${c.id}"> ${avatar(c)}
             <span><span class="name">${esc(c.nombre)}</span> <span class="user-tag">@${esc(c.username)}</span></span></label>`).join('')}</div>`}
      <div class="help" id="g-count">${t('create.min')}</div>
      <p class="form-error" hidden></p>
      <div class="form-actions">
        <button type="button" class="btn-secondary" data-close>${t('common.cancel')}</button>
        <button type="submit" class="btn-primary" ${sinCandidatos ? 'disabled' : ''}>${t('create.submit')}</button>
      </div>
    </form>`);

  const f = /** @type {HTMLFormElement} */ (modal.querySelector('#f-grupo'));
  const campo = (/** @type {string} */ n) => /** @type {HTMLInputElement} */ (f.elements.namedItem(n));
  const buscar = /** @type {HTMLInputElement | null} */ (modal.querySelector('#g-buscar'));
  const contador = /** @type {HTMLElement} */ (modal.querySelector('#g-count'));
  const seleccionados = () => [...f.querySelectorAll('input[name=miembro]:checked')].map((i) => /** @type {HTMLInputElement} */ (i).value);
  const incluirme = () => (me.is_admin ? campo('incluirme').checked : true);
  const total = () => seleccionados().length + (incluirme() ? 1 : 0);
  const actualizar = () => { contador.textContent = t('create.count', { n: total() }); };
  f.addEventListener('change', actualizar);
  actualizar();
  if (buscar) buscar.addEventListener('input', () => {
    const q = buscar.value.trim().toLowerCase();
    modal.querySelectorAll('.pick-list label').forEach((el) => {
      const l = /** @type {HTMLElement} */ (el);
      l.hidden = Boolean(q) && !(l.dataset.q || '').includes(q);
    });
  });
  campo('nombre').focus();

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(f, '');
    const nombre = campo('nombre').value.trim();
    const limite = parseFloat(campo('limite').value);
    const fecha = campo('fecha').value;
    if (!nombre) return showFormError(f, t('create.errName'));
    if (!(limite > 0)) return showFormError(f, t('create.errLimit'));
    if (!fecha) return showFormError(f, t('create.errDate'));
    if (fecha < hoy()) return showFormError(f, t('srv.pastDate'));
    if (total() < 3) return showFormError(f, t('srv.min3'));

    const btn = /** @type {HTMLButtonElement} */ (f.querySelector('button[type=submit]'));
    setBusy(btn, true, t('create.drawing'));
    let gid;
    try {
      gid = await crearGrupo({
        nombre, descripcion: /** @type {HTMLTextAreaElement} */ (f.elements.namedItem('descripcion')).value.trim(),
        limite, fecha, miembros: seleccionados(), incluirme: incluirme(),
      });
    } catch (err) {
      setBusy(btn, false);
      return showFormError(f, errMsg(err));
    }
    setBusy(btn, false);
    closeModal();
    toast(t('create.done'));
    location.hash = `#/grupo/${gid}`;
  });
}
