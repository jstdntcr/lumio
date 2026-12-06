import { defineConfig } from '@playwright/test';
const port = Number(process.env.E2E_PORT || 5173);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'ru-RU',
    headless: true,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 30000,
    env: { LUMIO_VITE_CACHE_DIR: `.cache/vite-e2e-${port}` },
  },
});
