import { defineConfig } from '@playwright/test';

const preview = 'npm run preview -- --host 127.0.0.1 --port 4175 --strictPort';

export default defineConfig({
  testDir: './tests',
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:4175' },
  webServer: {
    command: process.env.KANJI_TEST_BUILT_SITE === '1' ? preview : 'npm run build && ' + preview,
    url: 'http://127.0.0.1:4175',
    timeout: 120_000,
  },
});
