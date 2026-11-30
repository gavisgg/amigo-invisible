// @ts-check
/** Fechas, dinero y ordenación, en el idioma actual. */
import { locale } from '../i18n/index.js';

/** Fecha de hoy en formato YYYY-MM-DD (hora local) */
export const hoy = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

/** @param {string} fecha YYYY-MM-DD → días que faltan (negativo si ya pasó) */
export const diasHasta = (fecha) =>
  Math.round((+new Date(fecha + 'T00:00:00') - +new Date(hoy() + 'T00:00:00')) / 86400000);

/** @param {string} d YYYY-MM-DD → "5 de diciembre de 2026" */
export const fmtFecha = (d) =>
  new Date(d + 'T00:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });

/** @param {number | string} n → "20,00 €" */
export const fmtDinero = (n) => Number(n).toLocaleString(locale(), { style: 'currency', currency: 'EUR' });

/** @param {string} ts fecha y hora → "05/12, 18:30" */
export const fmtHora = (ts) =>
  new Date(ts).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** @param {string} ts fecha y hora → "05/12/2026" */
export const fmtDia = (ts) => new Date(ts).toLocaleDateString(locale());

/** Comparador para ordenar personas por nombre */
export const porNombre = (/** @type {{nombre: string}} */ a, /** @type {{nombre: string}} */ b) =>
  a.nombre.localeCompare(b.nombre, locale());

/**
 * Grupos ordenados: primero los próximos (el más cercano antes) y después los pasados.
 * @template {{ fecha: string }} G
 * @param {G[]} grupos
 * @returns {G[]}
 */
export function ordenarGrupos(grupos) {
  const h = hoy();
  const futuros = grupos.filter((g) => g.fecha >= h).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const pasados = grupos.filter((g) => g.fecha < h).sort((a, b) => b.fecha.localeCompare(a.fecha));
  return [...futuros, ...pasados];
}
