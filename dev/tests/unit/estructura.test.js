// Reglas de arquitectura de src/ (ver README, sección 2.1): las dependencias van en un solo sentido.
import { describe, it, expect } from 'vitest';
import { posix } from 'node:path';
import { archivosJs, leer } from '../utils.js';

// Qué capas puede importar cada capa
const PERMITIDO = {
  core: ['core'],
  i18n: ['i18n'],
  lib: ['lib', 'i18n'],
  api: ['api', 'core', 'lib', 'i18n'],
  components: ['components', 'api', 'core', 'lib', 'i18n'],
  views: ['views', 'components', 'api', 'core', 'lib', 'i18n'],
  raiz: ['raiz', 'views', 'components', 'api', 'core', 'lib', 'i18n'], // main.js y rutas.js
};

/** Capa de un archivo: "src/api/auth.js" → "api"; "src/main.js" → "raiz" */
const capa = (ruta) => {
  const partes = ruta.split('/');
  return partes.length === 2 ? 'raiz' : partes[1];
};

/** Imports relativos de un archivo, resueltos a rutas desde la raíz */
const imports = (ruta) =>
  [...leer(ruta).matchAll(/(?:^|\n)\s*import\s[^'"]*?['"](\.{1,2}\/[^'"]+)['"]/g)]
    .map((m) => posix.normalize(posix.join(posix.dirname(ruta), m[1])));

const archivos = archivosJs('src');

describe('arquitectura de src/', () => {
  it('cada archivo está en una capa conocida', () => {
    expect(archivos.filter((a) => !(capa(a) in PERMITIDO))).toEqual([]);
  });

  it('las dependencias van en un solo sentido (views → components → api → core · lib · i18n)', () => {
    const infracciones = [];
    for (const archivo of archivos) {
      for (const destino of imports(archivo)) {
        if (!PERMITIDO[capa(archivo)].includes(capa(destino))) infracciones.push(`${archivo} → ${destino}`);
      }
    }
    expect(infracciones).toEqual([]);
  });

  it('todos los imports apuntan a archivos que existen', () => {
    const existentes = new Set(archivos);
    const rotos = archivos.flatMap((a) => imports(a).filter((d) => !existentes.has(d)).map((d) => `${a} → ${d}`));
    expect(rotos).toEqual([]);
  });

  it('solo api/ (y el arranque) usa el cliente de Supabase: ni vistas ni componentes', () => {
    const indebidos = archivos.filter((a) => ['views', 'components'].includes(capa(a)))
      .filter((a) => imports(a).includes('src/core/supabase.js') || /\bsb\./.test(leer(a)));
    expect(indebidos).toEqual([]);
  });
});
