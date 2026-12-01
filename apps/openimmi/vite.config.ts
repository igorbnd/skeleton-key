import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { pwaOptions } from './scripts/pwa-options';

export default defineConfig({
  plugins: [react(), VitePWA(pwaOptions)],
  build: { outDir: 'dist', sourcemap: false },
});
