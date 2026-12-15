import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig(({ mode }) => {
  // Shell env wins over .env; restart the dev server to change the target.
  const env = loadEnv(mode, process.cwd(), '');
  const target = (
    process.env.THEBRAIN_PROXY_TARGET ??
    env.THEBRAIN_PROXY_TARGET ??
    'http://localhost:11522'
  ).replace(/\/+$/, '');

  const proxy = {
    '/api': {
      target,
      changeOrigin: true,
    },
  };

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 7173,
      proxy,
    },
    preview: {
      port: 7173,
      proxy,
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
  };
});
