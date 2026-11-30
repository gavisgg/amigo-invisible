/** Tarjeta de un grupo (dashboard y panel admin). */
import { t } from '../i18n/index.js';
import { esc } from '../lib/dom.js';
import { fmtFecha, fmtDinero } from '../lib/formato.js';
import { estadoFecha } from './ui.js';

/**
 * @param {{ id: string, nombre: string, descripcion: string, fecha: string, limite_dinero: number }} g
 * @param {number} [n] número de participantes
 */
export function tarjetaGrupo(g, n) {
  return `<a class="group-card" href="#/grupo/${g.id}">
    <div style="display:flex;justify-content:space-between;gap:.5rem;align-items:start">
      <h3>${esc(g.nombre)}</h3>${estadoFecha(g.fecha)}
    </div>
    <p class="desc">${esc(g.descripcion) || `<i>${t('group.noDesc')}</i>`}</p>
    <div class="meta"><span>📅 ${fmtFecha(g.fecha)}</span><span>💶 ${fmtDinero(g.limite_dinero)}</span><span>👥 ${n || 0}</span></div>
  </a>`;
}
