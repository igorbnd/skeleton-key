import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { makePwaOptions } from '../../scripts/pwa-options.ts';
export default defineConfig({
  plugins: [
    react(),
    VitePWA(
      makePwaOptions({ name: '__APP_NAME__', shortName: '__APP_NAME__', themeColor: '#1d4f7a', backgroundColor: '#ffffff' }),
    ),
  ],
  build: { outDir: 'dist', sourcemap: false },
});
