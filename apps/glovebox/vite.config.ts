import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { makePwaOptions } from '../../scripts/pwa-options.ts';

export default defineConfig({
  plugins: [
    react(),
    VitePWA(
      makePwaOptions({ name: 'Glovebox', shortName: 'Glovebox', themeColor: '#b3430b', backgroundColor: '#eef1f4' }),
    ),
  ],
  build: { outDir: 'dist', sourcemap: false },
});
