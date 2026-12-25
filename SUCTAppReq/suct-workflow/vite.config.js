import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));
const shimPath = path.resolve(here, 'src/shims/node-builtins.js');

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'node:events': shimPath,
      'node:module': shimPath,
      'node:url': shimPath,
      'node:vm': shimPath,
      events: shimPath,
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
