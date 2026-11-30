// Reglas de ESLint. Se ejecuta desde la raíz: npm run lint
import js from '@eslint/js';
import globals from 'globals';

export default [
  // Código que no es nuestro o no es de la web
  { ignores: ['vendor/**', 'node_modules/**', 'supabase/**', 'coverage/**'] },

  js.configs.recommended,

  // La web (src/): módulos que se ejecutan en el navegador
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },

  // Herramientas y tests (dev/): se ejecutan en Node con un navegador simulado
  {
    files: ['dev/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
  },
];
