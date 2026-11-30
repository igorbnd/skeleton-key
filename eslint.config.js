import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/.wrangler/**', 'planning/**'] },
  ...tseslint.configs.recommended,
  {
    // D-14: one-way dependencies. The kit never imports from apps.
    files: ['packages/skeleton-key/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['**/apps/**', '@apps/*', 'openimmi', 'openimmi/*', 'glovebox', 'glovebox/*'], message: 'D-14: the kit must not import from apps.' },
        ],
      }],
    },
  },
  {
    // D-14: apps import only public entry points of the kit, and never each other.
    files: ['apps/*/src/**/*.{ts,tsx}', 'apps/*/worker/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@skeleton-key/kit/src/*', '**/packages/skeleton-key/**'], message: 'D-14: import only public entry points of @skeleton-key/kit.' },
          { group: ['**/apps/*', '@apps/*'], message: 'D-14: apps must not import each other.' },
        ],
      }],
    },
  },
);
