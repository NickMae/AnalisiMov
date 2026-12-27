import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
// APP_VERSION e SCHEMA permettono di costruire la versione successiva per provare l'aggiornamento.
export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? '0.20.0'),
    __SCHEMA__: Number(process.env.SCHEMA ?? 5),
  },
  build: { outDir: process.env.OUT ?? 'dist', emptyOutDir: true, modulePreload: false, assetsInlineLimit: 0 },
  test: { environment: 'jsdom', include: ['test/**/*.test.ts'], testTimeout: 30000 },
});
