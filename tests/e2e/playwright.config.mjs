// E2E-Tests gegen den echten Server und einen Nachbau der Anthropic-API (kein API-Key, keine Kosten).
// Start: npm run test:e2e
import { defineConfig } from '@playwright/test';
import { APP_PORT, MOCK_PORT, BASE } from './helpers.mjs';

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.mjs/,
  // Ein Worker: Alle Tests teilen sich den Nachbau und lesen sein Anfrage-Log.
  workers: 1,
  timeout: 60_000,
  reporter: process.env.CI ? 'github' : 'list',
  outputDir: '../../test-results',
  use: { baseURL: BASE, browserName: 'chromium', viewport: { width: 1280, height: 800 } },
  webServer: [
    {
      command: 'node tests/e2e/mock-anthropic.mjs',
      cwd: '../..',
      url: `http://127.0.0.1:${MOCK_PORT}/_log`,
      env: { MOCK_PORT: String(MOCK_PORT) },
      reuseExistingServer: false
    },
    {
      command: 'node server.js',
      cwd: '../..',
      url: `${BASE}/api/config`,
      // Leere Werte sind gesetzt und schlagen deshalb eine lokale .env (dotenv überschreibt nichts).
      env: {
        PORT: String(APP_PORT),
        ANTHROPIC_API_KEY: 'sk-mock',
        ANTHROPIC_BASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
        ANTHROPIC_MODEL: 'claude-sonnet-5-5',
        OPENROUTER_API_KEY: '',
        ACCESS_CODE: '',
        WEB_SEARCH: 'off',
        RATE_LIMIT: '10000',
        LOG_USAGE: ''
      },
      reuseExistingServer: false
    }
  ]
});
