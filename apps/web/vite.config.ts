import { defineConfig, defaultClientConditions } from 'vite';
import react from '@vitejs/plugin-react';

const api = 'http://localhost:3001';

export default defineConfig({
  plugins: [react()],
  // Resolve @irs/shared from its TypeScript source, so no rebuild is needed while developing.
  resolve: { conditions: ['source', ...defaultClientConditions] },
  server: { port: 5173, proxy: { '/api': api } },
  preview: { port: 4173, proxy: { '/api': api } },
});
