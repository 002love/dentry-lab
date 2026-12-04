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
        find: /^@dentry\/lab\/react$/,
        replacement: fileURLToPath(
          new URL('../../packages/lab/src/react/index.ts', import.meta.url),
        ),
      },
      {
        find: /^@dentry\/lab$/,
        replacement: fileURLToPath(new URL('../../packages/lab/src/index.ts', import.meta.url)),
      },
    ],
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
