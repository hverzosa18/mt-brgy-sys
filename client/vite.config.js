import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In Docker the API is reachable as http://server:4000; locally it's localhost.
const apiTarget = process.env.VITE_API_PROXY_TARGET || 'http://localhost:4000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // @brgy/shared is a linked workspace package (served as source); pre-bundle its deps.
  optimizeDeps: { include: ['zod'] },
  server: {
    port: 5173,
    // Bind mounts on Windows/macOS don't emit file events inside containers.
    watch: process.env.VITE_USE_POLLING === 'true' ? { usePolling: true, interval: 300 } : undefined,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true, xfwd: true },
    },
  },
});
