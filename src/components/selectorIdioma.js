/**
 * Desplegable de idioma. Al cambiarlo, src/main.js guarda el idioma y vuelve a pintar la vista
 * (escucha los cambios de cualquier elemento con la clase "lang-select").
 */
import { t, LANGS, idioma } from '../i18n/index.js';

export function selectorIdioma() {
  const opts = Object.entries(LANGS).map(([code, l]) =>
    `<option value="${code}" ${code === idioma() ? 'selected' : ''}>${l.flag} ${l.label}</option>`).join('');
  return `<select class="lang-select" aria-label="${t('lang.label')}" title="${t('lang.label')}">${opts}</select>`;
}
