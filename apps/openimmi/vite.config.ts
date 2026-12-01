import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Task 1.1 scaffold. The PWA plugin and build-time scripts are added by later tasks.
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false },
});
