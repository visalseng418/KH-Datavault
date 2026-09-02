import path from 'path';
import { defineConfig } from 'vitest/config';

// Mirrors the path aliases in tsconfig.json — Vitest doesn't read tsconfig
// paths automatically, so they're declared again here.
export default defineConfig({
  resolve: {
    alias: {
      '@config': path.resolve(__dirname, 'src/config'),
      '@utils': path.resolve(__dirname, 'src/utils'),
      '@modules': path.resolve(__dirname, 'src/modules'),
      '@middlewares': path.resolve(__dirname, 'src/middlewares'),
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globals: false, // keep explicit imports (describe/it/expect) — clearer for a first test suite
  },
});