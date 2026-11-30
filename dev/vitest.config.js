// Configuración de los tests. Se ejecuta desde la raíz: npm test
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // La raíz del proyecto es la carpeta de arriba (este archivo está en dev/)
  root: fileURLToPath(new URL('..', import.meta.url)),
  test: {
    environment: 'happy-dom', // navegador simulado: document, window, localStorage…
    include: ['dev/tests/**/*.test.js'],
    setupFiles: ['dev/tests/setup.js'],
    restoreMocks: true,
  },
});
