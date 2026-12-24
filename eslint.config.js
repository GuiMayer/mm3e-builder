import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'tmp', 'output']),
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['**/entities/gameDataLoaders.ts', '**/__tests__/**'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/data/*.json'],
          message: 'Direct JSON imports from data/ are not allowed. Use gameDataLoaders instead.',
        }],
      }],
    },
  },
])
