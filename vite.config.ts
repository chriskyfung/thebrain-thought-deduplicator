import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 7173,
    proxy: {
      '/api': {
        target: 'http://localhost:11522',
        changeOrigin: true,
      },
    },
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      plugins: [visualizer({ filename: 'dist/stats.html', open: false })],
    },
  },
  resolve: {
    alias: {
      '@': '/src',
    },
    tsconfigPaths: true,
  },
});
