/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  // GitHub Pages serves this repo from /<repo>/; set VITE_BASE_PATH at build
  // time (e.g. /Kefe/). Local dev and preview keep the root base.
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    // The Arena preview proxy serves the app from a generated *.e2b.app host.
    allowedHosts: ['.e2b.app'],
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: ['.e2b.app'],
  },
  // Vite drops licence comments by default. Keep them, at the end of each
  // chunk: GSAP's licence does not allow its notices to be removed.
  esbuild: { legalComments: 'eof' },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        // Keep the framework runtime in long-lived, cacheable chunks so the
        // growing renderer catalogue does not invalidate React on every edit.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // Match exact package directories: `react-remove-scroll` and friends
          // are separate packages and must not be folded into the React chunk,
          // which would make vendor <-> react circular.
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (/node_modules\/@radix-ui\//.test(id)) return 'radix';
          return 'vendor';
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
