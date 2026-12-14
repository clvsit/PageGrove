import { defineConfig } from '@playwright/test';

// Local test servers must stay reachable on machines with HTTP(S) proxy settings.
process.env.NO_PROXY = [process.env.NO_PROXY, 'localhost', '127.0.0.1', '::1']
  .filter(Boolean)
  .join(',');
process.env.no_proxy = process.env.NO_PROXY;

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel:
      process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: 'mobile',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @pagegrove/api test:browser-server',
      url: 'http://127.0.0.1:4300/api/v1/health/ready',
      timeout: 60000,
      env: {
        NODE_ENV: 'test',
        WEB_ORIGIN: 'http://127.0.0.1:4173',
        DATABASE_URL: 'postgresql://unused:unused@localhost/browser_test',
        API_PORT: '4300',
      },
    },
    {
      command: 'pnpm exec vite --host 127.0.0.1 --port 4173',
      url: 'http://127.0.0.1:4173',
      timeout: 30000,
      env: { API_PORT: '4300' },
    },
  ],
});
