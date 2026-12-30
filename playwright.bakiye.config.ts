import { defineConfig } from '@playwright/test'
// Gerçek yerel Supabase ister: `npm run test:functions` açıkken çalıştırılır. Ekran genişlikleri tasarim.spec.ts içinde denetlenir.
export default defineConfig({ testDir: './tests/e2e', testMatch: 'bakiye-local.spec.ts', outputDir: './test-results/bakiye', timeout: 110_000, workers: 1, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173', channel: 'chrome', headless: true, trace: 'retain-on-failure', viewport: { width: 390, height: 900 } },
  webServer: { command: 'npm run dev:test', url: 'http://127.0.0.1:4173', reuseExistingServer: false, timeout: 120_000 } })
