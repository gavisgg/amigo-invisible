/** Utilidades para los tests: leer archivos del proyecto. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * Ruta absoluta de la raíz del proyecto.
 * npm siempre ejecuta los comandos desde la carpeta de package.json (la raíz).
 * (No se usa import.meta.url: en el navegador simulado no es una ruta de archivo.)
 */
export const RAIZ = process.cwd();

/** Contenido de un archivo, con la ruta relativa a la raíz */
export const leer = (ruta) => readFileSync(join(RAIZ, ruta), 'utf8');

/** Todos los .js de una carpeta (recursivo), con rutas relativas a la raíz y "/" como separador */
export function archivosJs(carpeta) {
  const res = [];
  const recorrer = (dir) => {
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (nombre.endsWith('.js')) res.push(relative(RAIZ, ruta).split(sep).join('/'));
    }
  };
  recorrer(join(RAIZ, carpeta));
  return res.sort();
}

/** Monta un HTML en un contenedor y lo devuelve (para inspeccionar lo que se pinta) */
export function montar(html) {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}
