import { defineConfig } from 'vite';

// Relative base so the built game works from any folder (GitHub Pages, itch.io, a CDN...).
export default defineConfig({
  base: './',
  server: { port: 5173, host: true },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
});
