/** Usuario ya registrado que ha abierto un enlace: "X te ha invitado — ¿Añadir como contacto?" */
import { t } from '../../i18n/index.js';
import { state } from '../../core/state.js';
import { esc, setBusy } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { invPendiente, infoInvitacion, aceptarInvitacion } from '../../api/invitaciones.js';
import { openModal, closeModal, toast } from '../ui.js';

/** @param {() => void} alAceptar  se llama tras aceptar (por ejemplo, para recargar el dashboard) */
export async function revisarInvitacionPendiente(alAceptar) {
  const code = invPendiente.get();
  if (!code) return;
  let inv;
  try { inv = await infoInvitacion(code); } catch (_) { return; }
  if (!inv) { invPendiente.clear(); return toast(t('invite.invalid'), 'error'); }
  if (inv.id === state.me.id) { invPendiente.clear(); return toast(t('invite.own')); }

  const modal = openModal(`
    <h2>${t('invite.pendingTitle', { name: esc(inv.nombre) })}</h2>
    <p>${t('invite.pendingText', { name: esc(inv.nombre), username: esc(inv.username) })}</p>
    <div class="form-actions">
      <button class="btn-secondary" id="inv-ignorar">${t('invite.ignore')}</button>
      <button class="btn-primary" id="inv-aceptar">${t('invite.accept')}</button>
    </div>`);
  modal.querySelector('#inv-ignorar')?.addEventListener('click', () => { invPendiente.clear(); closeModal(); });
  modal.querySelector('#inv-aceptar')?.addEventListener('click', async (e) => {
    const btn = /** @type {HTMLButtonElement} */ (e.currentTarget);
    setBusy(btn, true);
    try {
      await aceptarInvitacion(code);
    } catch (err) {
      setBusy(btn, false);
      return toast(errMsg(err), 'error');
    }
    invPendiente.clear();
    closeModal();
    toast(t('invite.accepted', { name: inv.nombre }));
    alAceptar();
  });
}
