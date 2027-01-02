import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/stats': 'http://127.0.0.1:8000',
      '/health': 'http://127.0.0.1:8000',
      '/persons': 'http://127.0.0.1:8000',
      '/match-candidates': 'http://127.0.0.1:8000',
      '/review-items': 'http://127.0.0.1:8000',
      '/schema': 'http://127.0.0.1:8000',
    },
  },
});
