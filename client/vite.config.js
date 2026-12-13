import path from 'node:path';
import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = {
    ...loadEnv(mode, path.resolve(process.cwd(), '..'), ''),
    ...loadEnv(mode, process.cwd(), ''),
  };
  const backendUrl = (
    env.VITE_BACKEND_URL ||
    env.VITE_API_PROXY_TARGET ||
    process.env.VITE_BACKEND_URL ||
    process.env.VITE_API_PROXY_TARGET ||
    'http://localhost:5001'
  ).replace(/\/+$/, '');

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: backendUrl,
          changeOrigin: true,
          rewrite: (reqPath) => reqPath.replace(/^\/api/, ''),
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './test/setup.js',
    },
  };
});
