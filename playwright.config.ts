import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

/** Tests run against the production build, so the content security policy and file paths are covered too. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}/`, acceptDownloads: true, trace: 'retain-on-failure', locale: 'en-GB' },
  projects: [
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } },
    },
    { name: 'firefox', use: devices['Desktop Firefox'], grep: /@smoke/ },
    { name: 'webkit', use: devices['Desktop Safari'], grep: /@smoke/ },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: true,
    timeout: 90_000,
  },
});
