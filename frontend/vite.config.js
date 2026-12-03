import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy is optional; the app uses VITE_API_BASE_URL / VITE_WS_URL directly.
  },
  build: {
    outDir: 'dist',
  },
});
