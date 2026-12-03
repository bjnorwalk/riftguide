import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');

          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }

          if (
            normalized.includes('/src/data/sourceChecked') ||
            normalized.includes('/src/data/sourceBuilds') ||
            normalized.includes('/src/data/sourceTierStats')
          ) {
            return 'data-source-builds';
          }

          if (
            normalized.includes('/src/data/modeGuides') ||
            normalized.includes('/src/data/guides') ||
            normalized.includes('/src/data/esports') ||
            normalized.includes('/src/data/roadmap')
          ) {
            return 'data-guides';
          }
        }
      }
    }
  },
  server: {
    port: 5174,
    proxy: {
      '/api': 'http://127.0.0.1:8787'
    }
  }
});
