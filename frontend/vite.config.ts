import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

function localHttps() {
  if (process.env.LUMIO_HTTPS !== '1') return undefined;

  try {
    return {
      cert: readFileSync(new URL('../.certs/dev.pem', import.meta.url)),
      key: readFileSync(new URL('../.certs/dev-key.pem', import.meta.url)),
    };
  } catch {
    throw new Error('Сначала выполните npm run dev:https:setup из корня проекта.');
  }
}

export default defineConfig({
  cacheDir: process.env.LUMIO_VITE_CACHE_DIR || 'node_modules/.vite',
  plugins: [react(), tailwind()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    https: localHttps(),
    fs: { deny: ['.env', '.env.*', '*.{crt,pem,key,cer}', '**/.git/**', '**/.certs/**'] },
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.DEV_API_TARGET || 'http://127.0.0.1:5000' },
      '/socket.io': {
        target: process.env.DEV_API_TARGET || 'http://127.0.0.1:5000',
        ws: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
