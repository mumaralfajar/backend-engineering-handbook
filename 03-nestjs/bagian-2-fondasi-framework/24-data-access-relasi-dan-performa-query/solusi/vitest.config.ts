// File: solusi/vitest.config.ts
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
  test: {
    include: ['latihan-*/test/**/*.spec.ts'],
    // Vitest tidak mengisi process.env dari .env; muat sebelum setiap file test.
    setupFiles: ['dotenv/config'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
