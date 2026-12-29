import { defineConfig } from '@playwright/test'
// Tasarım v4: bütün istekler test içinde karşılanır; canlı veya yerel veritabanı gerekmez.
const port = process.env.TASARIM_PORT || '4192'
export default defineConfig({
  testDir: './tests/e2e', testMatch: 'tasarim.spec.ts', outputDir: `./test-results/tasarim-${port}`, timeout: 40_000, workers: 3, fullyParallel: true, reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, channel: 'chrome', headless: true, trace: 'retain-on-failure' },
  projects: [360, 390, 768, 1024, 1440].map(width => ({ name: `${width}px`, use: { viewport: { width, height: 900 } } })),
  webServer: { command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort`, url: `http://127.0.0.1:${port}`,
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'tasarim-yerel-ornek' }, reuseExistingServer: false },
})
