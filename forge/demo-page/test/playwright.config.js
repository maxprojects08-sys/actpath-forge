import { defineConfig } from '@playwright/test';

/** Another port lets two copies of the repository run their tests at the same time. */
const port = Number(process.env.ACTPATH_DEMO_PORT ?? 18768);

export default defineConfig({
  testDir: '.',
  outputDir: `../../node_modules/.demo-page-test-${port}`,
  fullyParallel: true,
  use: {
    browserName: 'chromium',
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.ACTPATH_CHROMIUM_PATH || undefined },
  },
  // The built page. The tests answer for the service, so its address here is one that never replies.
  webServer: { command: `node ../serve.mjs ${port} http://127.0.0.1:9`, port },
});
