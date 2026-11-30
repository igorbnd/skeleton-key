// Dev-only. There is no build script for the playground and nothing imports it.
import { defineConfig } from 'vite';

export default defineConfig({
  root: import.meta.dirname,
  server: { host: '127.0.0.1' },
});
