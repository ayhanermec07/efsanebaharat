import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(import.meta.url)('typescript')
const source = readFileSync(path.join(root, 'src/lib/seo.ts'), 'utf8')
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText
const module = { exports: {} }
new Function('exports', 'module', code)(module.exports, module)
const { seoForPath, categoryTitle, categoryDescription } = module.exports
const SITE = 'https://www.efsanebaharat.com'

test('açık mağaza rotaları ayrı başlık, açıklama ve temiz canonical üretir', () => {
  const seo = seoForPath('/urunler', SITE)
  assert.match(seo.title, /Ürünler.*\| Efsane Baharat$/)
  assert.ok(seo.description.length >= 70 && seo.description.length <= 170)
  assert.equal(seo.canonical, `${SITE}/urunler`)
  assert.equal(seo.robots, 'index,follow')
  const home = seoForPath('/', SITE)
  assert.match(home.title, /Baharat/)
  assert.match(home.description, /Antalya/)
  assert.match(home.description, /toptan/)
})

test('ürün, kategori ve yasal sayfalar Google\'a açıktır ve kendi canonical adresini taşır', () => {
  for (const route of ['/urun/kekik-abc', '/kategori/bitki-caylari', '/kvkk', '/teslimat-kargo', '/tarifler', '/tarif/kisir']) {
    const seo = seoForPath(route, SITE)
    assert.equal(seo.robots, 'index,follow', route)
    assert.equal(seo.canonical, `${SITE}${route}`, route)
  }
  const robotsTxt = readFileSync(path.join(root, 'public/robots.txt'), 'utf8')
  assert.ok(!/Disallow:\s*\/(urun|kategori)\//.test(robotsTxt), 'robots.txt ürün ve kategori sayfalarını engellememeli')
  for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) assert.match(robotsTxt, new RegExp(`User-agent: ${bot}`))
  assert.match(robotsTxt, /Sitemap: https:\/\/www\.efsanebaharat\.com\/sitemap\.xml/)
})

test('kategori başlığı ve açıklaması', () => {
  assert.equal(categoryTitle('Kekik'), 'Kekik Satın Al | Efsane Baharat')
  assert.match(categoryDescription('Kekik', null), /Kekik çeşitlerini/)
  assert.ok(categoryDescription('Kekik', 'x'.repeat(300)).length <= 160)
})

test('hesap, ödeme, yönetim ve bilinmeyen yollar indekslenmez', () => {
  for (const route of ['/admin', '/admin/siparisler', '/hesabim', '/sepet', '/odeme-basarili', '/urun/123/ek', '/bilinmeyen']) {
    const seo = seoForPath(route, SITE)
    assert.equal(seo.robots, 'noindex,nofollow', route)
    assert.equal(seo.canonical, null, route)
  }
  assert.equal(seoForPath('/sepet', SITE).title, 'Sepetim | Efsane Baharat')
})
