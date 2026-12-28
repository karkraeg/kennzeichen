import { defineConfig, devices } from '@playwright/test';

// Tests laufen gegen den Produktions-Build, weil der Service Worker nur dort existiert.
// Mit BASIS_URL gegen einen schon laufenden Server, z. B. den eigenen Entwicklungsserver eines Agenten.
const basis = process.env.BASIS_URL;
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  use: {
    baseURL: basis ?? 'http://localhost:4173',
    ...devices['Pixel 7'],
    channel: process.env.PW_CHANNEL || undefined
  },
  webServer: basis ? undefined : {
    command: 'node build',
    url: 'http://localhost:4173/api/health',
    env: { PORT: '4173', ORIGIN: 'http://localhost:4173', DB_PFAD: 'var/e2e.sqlite' },
    reuseExistingServer: false
  }
});
