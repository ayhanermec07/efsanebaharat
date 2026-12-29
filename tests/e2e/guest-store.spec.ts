import { expect, test, type Page } from '@playwright/test'

const remoteRequests = new WeakMap<Page, string[]>()

async function expectNoHorizontalOverflow(page: Page) {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(sizes.content, `Yatay taşma: ${sizes.content}px > ${sizes.viewport}px`).toBeLessThanOrEqual(sizes.viewport)
}

test.beforeEach(async ({ page }) => {
  const remoteSupabaseRequests: string[] = []
  remoteRequests.set(page, remoteSupabaseRequests)
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (/^\/(rest|auth|functions|storage)\/v1\//.test(url.pathname) && (url.hostname !== '127.0.0.1' || url.port !== '54321')) {
      remoteSupabaseRequests.push(url.origin)
    }
  })
})

test.afterEach(async ({ page }) => {
  expect(remoteRequests.get(page), 'Canlı Supabase isteği olmamalı').toEqual([])
})

test('ziyaretçi katalogdan ürün detayına geçer', async ({ page }) => {
  await page.goto('/urunler', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Tüm ürünler', exact: true })).toBeVisible()
  const product = page.locator('article a[href^="/urun/"]').first()
  await expect(product).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await product.click()
  await expect(page).toHaveURL(/\/urun\/[a-z0-9-]*[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i)
  await expect(page.locator('h1')).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('ziyaretçi boş sepeti ve alışveriş bağlantısını görür', async ({ page }) => {
  await page.goto('/sepet', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Sepetiniz henüz boş' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ürünleri keşfet' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('ziyaretçi giriş ve iletişim sayfalarına ulaşır', async ({ page }) => {
  await page.goto('/giris', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: /giriş/i }).first()).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.goto('/bize-ulasin', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: /bize ulaşın/i }).first()).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('Site teması, arama ve mobil menü klavyesi birlikte çalışır', async ({ page }) => {
  test.setTimeout(90_000)
  await page.route('**/rest/v1/kampanyalar*', (route) => route.fulfill({ json: [] }))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Baharat, bitki çayı ve aktar ürünleri', level: 1 })).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => page.locator('.heroTitle').evaluate(element => getComputedStyle(element).fontFamily)).toContain('Cormorant')
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--site-primary-color').trim())).toBe('#183f32')
  await expectNoHorizontalOverflow(page)

  const narrow = (page.viewportSize()?.width ?? 1440) < 1024
  if (narrow) {
    const opener = page.getByRole('button', { name: 'Menüyü aç', exact: true })
    await opener.click()
    const menu = page.getByRole('dialog', { name: 'Menü', exact: true })
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).not.toBeVisible()
    await expect(opener).toBeFocused()
  }

  await page.locator('header').getByRole('button', { name: narrow ? 'Ürün ara' : 'Ara', exact: true }).click()
  await page.getByRole('dialog', { name: 'Ara', exact: true }).getByRole('searchbox').fill('Baharat')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/urunler\?q=Baharat$/)
  await expectNoHorizontalOverflow(page)
})

test('logo ayarı yüklenirken yapay zeka simgesi görünmez', async ({ page }) => {
  let releaseSettings!: () => void
  const settingsGate = new Promise<void>((resolve) => { releaseSettings = resolve })
  await page.route('**/rest/v1/site_settings*', async (route) => {
    await settingsGate
    await route.fulfill({
      json: [{ setting_key: 'logo', setting_value: { url: '/icon.svg', width: 120, format: 'wordmark' } }],
    })
  })

  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('header')).toBeVisible()
    await expect(page.locator('header svg.lucide-sparkles')).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  } finally {
    releaseSettings()
  }
  await expect(page.locator('header img[src="/icon.svg"]')).toBeVisible()
})


test('bütün açık sayfalar dar ekranlarda taşmadan açılır', async ({ page }) => {
  test.setTimeout(90_000)
  for (const route of ['/kayit', '/sifre-sifirla', '/sifre-yenile', '/kampanyalar', '/en-cok-satan', '/odeme-basarili', '/odeme-basarisiz', '/favoriler', '/tarifler', '/bulunamayan-sayfa']) {
    await page.goto(route, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('main h1, main h2').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
  }
})
