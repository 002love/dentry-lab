import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      {
        find: '@',
        replacement: fileURLToPath(new URL('./src', import.meta.url)),
      },
      {
        find: /^@dentryrocks\/lab\/react$/,
        replacement: fileURLToPath(
          new URL('../../packages/lab/src/react/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dentryrocks\/lab\/dither$/,
        replacement: fileURLToPath(
          new URL('../../packages/lab/src/effects/dither/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dentryrocks\/lab\/dotwave$/,
        replacement: fileURLToPath(
          new URL('../../packages/lab/src/effects/dotwave/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dentryrocks\/lab\/ember$/,
        replacement: fileURLToPath(
          new URL('../../packages/lab/src/effects/ember/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dentryrocks\/lab\/signal$/,
        replacement: fileURLToPath(
          new URL('../../packages/lab/src/effects/signal/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dentryrocks\/lab\/mercury$/,
        replacement: fileURLToPath(
          new URL('../../packages/lab/src/effects/mercury/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dentryrocks\/lab\/prism$/,
        replacement: fileURLToPath(
          new URL('../../packages/lab/src/effects/prism/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dentryrocks\/lab$/,
        replacement: fileURLToPath(new URL('../../packages/lab/src/index.ts', import.meta.url)),
      },
    ],
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
