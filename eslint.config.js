// ESLint (flat config): TypeScript + правила хуків React.
// Форматування — справа Prettier (`npm run format`), тут лише помилки логіки.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['.output/', '.wxt/', 'node_modules/', 'test-results/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
    rules: {
      // Лише класичні правила хуків; правила React Compiler (purity, refs…) не вмикаємо — у збірці Preact.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // Невикористане вже ловить tsc (noUnusedLocals / noUnusedParameters).
      '@typescript-eslint/no-unused-vars': 'off',
      // `any` місцями свідомо: відповіді чужих API, postMessage плеєрів.
      '@typescript-eslint/no-explicit-any': 'off',
      // Порожній catch — «не вийшло, і гаразд» (сховище, чужі фрейми).
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['scripts/**/*.mjs', 'store/**/*.mjs', 'e2e/**/*.ts', '*.config.{js,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
);
