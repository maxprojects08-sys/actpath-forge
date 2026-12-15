import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  use: {
    browserName: 'chromium',
    baseURL: 'http://127.0.0.1:18767',
    viewport: { width: 1280, height: 800 },
    launchOptions: { executablePath: process.env.ACTPATH_CHROMIUM_PATH || undefined },
  },
  webServer: { command: 'node serve-preview.mjs', port: 18767 },
});
