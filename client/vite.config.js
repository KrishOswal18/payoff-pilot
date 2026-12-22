import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// While developing, requests to /api are passed on to the Express server on port 5050.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:5050' },
  },
  build: {
    // Recharts is big; keep it in its own file so the app code stays small and cacheable
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'charts';
        },
      },
    },
  },
});
