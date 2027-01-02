import { defineConfig, devices } from '@playwright/test';

/*
 * Screenshots of the studio for vespercms.com's home page, not tests:
 * `npm run screens` writes them into apps/site/src/assets/home/.
 *
 * A config of its own, so `npm run e2e` never runs them. Its server is the
 * cloud tests' (scripts/cloud-site.mjs), with names fit for pictures, and a
 * preview for the pictures that show one. It has their ports and copy too, so never run it beside
 * `npm run e2e`.
 */
export default defineConfig({
  testDir: 'e2e/screens',
  testMatch: '*.screens.ts',
  // Kept apart from the e2e tests' results, which a run of either clears.
  outputDir: 'test-results/screens',
  // One at a time: they share the fake cloud's drafts.
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  timeout: 60_000,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    launchOptions: { args: ['--host-resolver-rules=MAP *.localhost 127.0.0.1'] },
  },
  webServer: {
    command: 'node scripts/cloud-site.mjs --serve --screens',
    url: 'http://127.0.0.1:4407/',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
