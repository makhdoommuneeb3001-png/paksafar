import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Never emit source maps in production builds — they would expose the
  // full client source in client/dist.
  build: { sourcemap: false },
  server: { port: 5173, proxy: { '/api': 'http://localhost:5000' } },
  preview: { port: 4173, proxy: { '/api': 'http://localhost:5000' } },
});
