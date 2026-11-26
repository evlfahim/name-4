import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: 'src/web',
  build: { outDir: '../../dist', emptyOutDir: true },
  resolve: {
    alias: {
      '@core': fileURLToPath(new URL('./packages/core/src', import.meta.url)),
    },
  },
  test: {
    root: fileURLToPath(new URL('.', import.meta.url)),
    globals: true,
    environment: 'node',
    include: ['packages/core/test/**/*.test.ts', 'src/web/**/*.test.ts', 'cli/**/*.test.ts'],
  },
});
