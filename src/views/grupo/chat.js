/** Chat del grupo en tiempo real. */
import { t } from '../../i18n/index.js';
import { esc } from '../../lib/dom.js';
import { fmtHora } from '../../lib/formato.js';
import { errMsg } from '../../lib/errores.js';
import { enviarMensaje, suscribirMensajes } from '../../api/chat.js';
import { toast } from '../../components/ui.js';

export function chatHtml(/** @type {any} */ ctx) {
  return `<section class="card chat">
    <div class="section-title"><h2>${t('chat.title')}</h2></div>
    <div class="chat-messages" id="chat-msgs"></div>
    ${ctx.soyMiembro ? `<form class="chat-form" id="f-chat">
      <input name="texto" type="text" maxlength="2000" placeholder="${t('chat.placeholder')}" autocomplete="off">
      <button class="btn-primary">${t('chat.send')}</button></form>`
      : `<p class="muted small">${t('chat.onlyMembers')}</p>`}
  </section>`;
}

/** Pinta los mensajes, escucha los nuevos y conecta el formulario de envío */
export function iniciarChat(/** @type {any} */ ctx) {
  const { id, me, mensajes, nombreDe } = ctx;
  const $msgs = /** @type {HTMLElement} */ (document.getElementById('chat-msgs'));
  const pintados = new Set();
  const pintarMensaje = (/** @type {any} */ m) => {
    if (pintados.has(m.id)) return;
    pintados.add(m.id);
    const mio = m.user_id === me.id;
    const div = document.createElement('div');
    div.className = 'msg' + (mio ? ' mine' : '');
    div.innerHTML = `<div class="who">${mio ? t('common.you') : esc(nombreDe(m.user_id))} · ${fmtHora(m.created_at)}</div>
      <div class="bubble">${esc(m.contenido)}</div>`;
    const abajo = $msgs.scrollHeight - $msgs.scrollTop - $msgs.clientHeight < 80;
    $msgs.appendChild(div);
    if (abajo || mio) $msgs.scrollTop = $msgs.scrollHeight;
  };
  if (!mensajes.length) $msgs.innerHTML = `<p class="muted small" id="chat-vacio" style="text-align:center;margin:auto">${t('chat.empty')}</p>`;
  mensajes.forEach(pintarMensaje);
  $msgs.scrollTop = $msgs.scrollHeight;
  const recibir = (/** @type {any} */ m) => { document.getElementById('chat-vacio')?.remove(); pintarMensaje(m); };

  suscribirMensajes(id, recibir);

  const fChat = /** @type {HTMLFormElement | null} */ (document.getElementById('f-chat'));
  if (!fChat) return;
  const input = /** @type {HTMLInputElement} */ (fChat.elements.namedItem('texto'));
  fChat.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texto = input.value.trim();
    if (!texto) return;
    const btn = /** @type {HTMLButtonElement} */ (fChat.querySelector('button'));
    btn.disabled = true;
    try {
      const fila = await enviarMensaje(id, me.id, texto);
      input.value = '';
      input.focus();
      recibir(fila);
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      btn.disabled = false;
    }
  });
}
