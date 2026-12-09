import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: fileURLToPath(new URL('src/index.ts', import.meta.url)),
        'dither/index': fileURLToPath(new URL('src/effects/dither/index.ts', import.meta.url)),
        'dotwave/index': fileURLToPath(new URL('src/effects/dotwave/index.ts', import.meta.url)),
        'ember/index': fileURLToPath(new URL('src/effects/ember/index.ts', import.meta.url)),
        'mercury/index': fileURLToPath(new URL('src/effects/mercury/index.ts', import.meta.url)),
        'signal/index': fileURLToPath(new URL('src/effects/signal/index.ts', import.meta.url)),
        'prism/index': fileURLToPath(new URL('src/effects/prism/index.ts', import.meta.url)),
        'spectral/index': fileURLToPath(new URL('src/effects/spectral/index.ts', import.meta.url)),
        'react/index': fileURLToPath(new URL('src/react/index.ts', import.meta.url)),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    target: 'es2022',
    minify: false,
    rollupOptions: {
      external: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      onwarn(warning, warn) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return;
        warn(warning);
      },
      output: {
        chunkFileNames: 'chunks/[name]-[hash].js',
        banner(chunk) {
          if (chunk.name === 'react/index') {
            return '"use client";';
          }
          return '';
        },
      },
    },
  },
});
