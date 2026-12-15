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
    plugins: [
      react(),
      tailwindcss(),
      ...(process.env.ANALYZE === 'true'
        ? [visualizer({ filename: 'dist/stats.html', open: false, gzipSize: true })]
        : []),
    ],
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
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
                priority: 20,
              },
              {
                name: 'ui-vendor',
                test: /node_modules[\\/](?:@radix-ui|@floating-ui|lucide-react|sonner|tailwind-merge|class-variance-authority|clsx)[\\/]/,
                priority: 15,
              },
              {
                name: 'data-vendor',
                test: /node_modules[\\/](?:@tanstack|zod|zustand)[\\/]/,
                priority: 10,
              },
            ],
          },
        },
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
