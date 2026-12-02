import { defineConfig } from 'vitest/config';

const shared = { testTimeout: 60_000, setupFiles: ['./vitest.setup.ts'] };

export default defineConfig({
  test: {
    projects: [
      {
        extends: false,
        test: {
          ...shared,
          name: 'node',
          environment: 'node',
          include: ['packages/*/{src,test}/**/*.test.ts', 'apps/*/{src,test,scripts}/**/*.test.ts', 'templates/*/{src,scripts}/**/*.test.ts', 'scripts/**/*.test.ts'],
        },
      },
      {
        // DOM smoke tests (`*.test.tsx`) run under jsdom. JSX uses tsconfig's `react-jsx`.
        extends: false,
        test: {
          ...shared,
          name: 'dom',
          environment: 'jsdom',
          include: ['packages/*/{src,test}/**/*.test.tsx', 'apps/*/{src,test}/**/*.test.tsx', 'templates/*/{src,scripts}/**/*.test.tsx'],
        },
      },
    ],
  },
});
