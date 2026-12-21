/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Same-origin /api in dev so the refresh cookie (Path=/api/v1/auth) is sent.
  // maplibre-gl v6 loads its worker via a relative URL that Vite's prebundling breaks.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  server: { proxy: { '/api': { target: 'http://localhost:4000', ws: true } } },
  test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'] },
});
