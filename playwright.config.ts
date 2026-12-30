import { defineConfig } from '@playwright/test';

// Not 4173, where the real app and its data may be open.
const baseURL = 'http://localhost:4174';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 3,
  use: {
    actionTimeout: 8_000,
    baseURL,
    channel: 'chrome',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    timezoneId: 'America/New_York',
    permissions: ['clipboard-read', 'clipboard-write'],
  },
  // Tests run on the built app, so run `npm run build` first. BUILD tests one in another folder.
  webServer: { command: `node serve.mjs "${process.env.BUILD ?? 'dist'}" --port=4174`, url: baseURL },
});
