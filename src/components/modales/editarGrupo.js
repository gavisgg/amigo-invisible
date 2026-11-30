/** Ventana "Editar grupo" (super admin o creador): nombre, descripción, límite y fecha. No toca el sorteo. */
import { t } from '../../i18n/index.js';
import { esc, setBusy, showFormError } from '../../lib/dom.js';
import { hoy } from '../../lib/formato.js';
import { errMsg } from '../../lib/errores.js';
import { editarGrupo } from '../../api/grupos.js';
import { openModal, closeModal, toast } from '../ui.js';

/**
 * @param {{ id: string, nombre: string, descripcion: string, limite_dinero: number, fecha: string }} g
 * @param {() => void} alGuardar  se llama tras guardar (por ejemplo, para recargar la página del grupo)
 */
export function modalEditarGrupo(g, alGuardar) {
  // Si el grupo ya pasó, se permite mantener su fecha; una fecha nueva no puede ser pasada
  const minFecha = g.fecha < hoy() ? g.fecha : hoy();
  const modal = openModal(`
    <h2>${t('edit.title')}</h2>
    <p class="muted small">${t('edit.intro')}</p>
    <form id="f-editar" novalidate>
      <label for="e-nombre">${t('create.name')}</label>
      <input id="e-nombre" name="nombre" type="text" maxlength="80" value="${esc(g.nombre)}" required>
      <label for="e-desc">${t('create.desc')}</label>
      <textarea id="e-desc" name="descripcion" maxlength="2000" placeholder="${t('create.descPh')}">${esc(g.descripcion)}</textarea>
      <div class="row">
        <div><label for="e-lim">${t('create.limit')}</label>
          <input id="e-lim" name="limite" type="number" min="1" step="0.01" value="${esc(g.limite_dinero)}" required></div>
        <div><label for="e-fecha">${t('create.date')}</label>
          <input id="e-fecha" name="fecha" type="date" min="${minFecha}" value="${esc(g.fecha)}" required></div>
      </div>
      <p class="form-error" hidden></p>
      <div class="form-actions">
        <button type="button" class="btn-secondary" data-close>${t('common.cancel')}</button>
        <button type="submit" class="btn-primary">${t('edit.save')}</button>
      </div>
    </form>`);

  const f = /** @type {HTMLFormElement} */ (modal.querySelector('#f-editar'));
  const campo = (/** @type {string} */ n) => /** @type {HTMLInputElement} */ (f.elements.namedItem(n));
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
    if (fecha !== g.fecha && fecha < hoy()) return showFormError(f, t('srv.pastDate'));

    const btn = /** @type {HTMLButtonElement} */ (f.querySelector('button[type=submit]'));
    setBusy(btn, true, t('edit.saving'));
    try {
      await editarGrupo(g.id, {
        nombre, limite, fecha,
        descripcion: /** @type {HTMLTextAreaElement} */ (f.elements.namedItem('descripcion')).value.trim(),
      });
    } catch (err) {
      setBusy(btn, false);
      return showFormError(f, errMsg(err));
    }
    closeModal();
    toast(t('edit.done'));
    alGuardar();
  });
}
