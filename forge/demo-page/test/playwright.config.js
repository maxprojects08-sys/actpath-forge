import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  outputDir: '../../node_modules/.demo-page-test',
  fullyParallel: true,
  use: {
    browserName: 'chromium',
    baseURL: 'http://127.0.0.1:18768',
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.ACTPATH_CHROMIUM_PATH || undefined },
  },
  // The built page. The tests answer for the service, so its address here is one that never replies.
  webServer: { command: 'node ../serve.mjs 18768 http://127.0.0.1:9', port: 18768 },
});
