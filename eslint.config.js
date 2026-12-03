import tseslint from 'typescript-eslint';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/.wrangler/**', 'planning/**', '.test-tmp/**'] },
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
    // Accessibility and hooks rules for kit UI code.
    files: ['packages/skeleton-key/{src,harness}/**/*.tsx'],
    plugins: { 'jsx-a11y': jsxA11y, 'react-hooks': reactHooks },
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    // Core takes `today` as a parameter. The UI reads the system clock in exactly one place: src/ui/clock.ts.
    files: ['packages/skeleton-key/src/ui/**/*.{ts,tsx}'],
    ignores: ['packages/skeleton-key/src/ui/clock.ts'],
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: 'Read the clock only through src/ui/clock.ts.' },
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Read the clock only through src/ui/clock.ts.' },
      ],
    },
  },
  {
    // D-14: apps import only public entry points of the kit, and never each other.
    // Public entry points: core, storage, platform, ui, i18n (and news later). `@skeleton-key/kit/ui` and `/i18n` are one segment, so the deep-path pattern below allows them.
    files: ['apps/*/src/**/*.{ts,tsx}', 'apps/*/worker/**/*.ts', 'apps/*/scripts/**/*.ts', 'templates/*/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@skeleton-key/kit/src', '@skeleton-key/kit/src/**', '@skeleton-key/kit/*/*', '**/packages/skeleton-key', '**/packages/skeleton-key/**'], message: 'D-14: import only public entry points of @skeleton-key/kit (no deep or internal paths, no relative paths into packages/skeleton-key).' },
          { group: ['**/apps/*', '@apps/*'], message: 'D-14: apps must not import each other.' },
        ],
      }],
    },
  },
  {
    // The app DOM smoke test reuses the kit's `mount-app` test support, which is not a public entry point.
    // Only the relative-path pattern is lifted, and only for that one file. Everything else stays restricted.
    files: ['apps/*/src/app.smoke.test.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@skeleton-key/kit/src', '@skeleton-key/kit/src/**', '@skeleton-key/kit/*/*'], message: 'D-14: import only public entry points of @skeleton-key/kit.' },
          { group: ['**/apps/*', '@apps/*'], message: 'D-14: apps must not import each other.' },
        ],
      }],
    },
  },
  {
    // Templates are starting points for apps: same public-entry-point rule, never import apps.
    files: ['templates/*/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@skeleton-key/kit/src', '@skeleton-key/kit/src/**', '@skeleton-key/kit/*/*', '**/packages/skeleton-key', '**/packages/skeleton-key/**'], message: 'D-14: import only public entry points of @skeleton-key/kit (no deep or internal paths, no relative paths into packages/skeleton-key).' },
          { group: ['**/apps/*', '@apps/*'], message: 'D-14: templates must not import apps.' },
        ],
      }],
    },
  },
  {
    // The one exception to D-14 for scripts: a wrapper may import the kit harness CSP (relative path) so the CSP string has one source.
    // Everything else stays restricted, including deep `@skeleton-key/kit/*/*` paths and imports of other apps.
    files: ['apps/*/scripts/write-headers.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@skeleton-key/kit/src', '@skeleton-key/kit/src/**', '@skeleton-key/kit/*/*'], message: 'D-14: import only public entry points of @skeleton-key/kit.' },
          { group: ['**/apps/*', '@apps/*'], message: 'D-14: apps must not import each other.' },
        ],
      }],
    },
  },
);
