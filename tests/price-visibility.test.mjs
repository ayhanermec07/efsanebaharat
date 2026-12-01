import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import * as seoPaths from '../src/lib/seo-paths.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(import.meta.url)('typescript')
const load = (file) => {
  const code = ts.transpileModule(readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const module = { exports: {} }
  new Function('exports', 'module', 'require', code)(module.exports, module, (name) => {
    if (name.endsWith('seo-paths.mjs')) return seoPaths
    throw new Error(`unexpected import ${name}`)
  })
  return module.exports
}
const { canSeePrices, PUBLIC_PRICES_ENABLED } = load('src/lib/price-visibility.ts')
const { productJsonLd } = load('src/lib/productSeo.ts')

test('perakende fiyatlar herkese açıktır', () => {
  assert.equal(PUBLIC_PRICES_ENABLED, true)
  assert.equal(canSeePrices({}), true)
  assert.equal(canSeePrices({ musteriTipi: 'musteri' }), true)
})

test('herkese açık fiyat kapatılırsa yalnız bayi, XML müşterisi ve yönetici görür', () => {
  assert.equal(canSeePrices({ publicPrices: false }), false)
  assert.equal(canSeePrices({ musteriTipi: 'musteri', publicPrices: false }), false)
  assert.equal(canSeePrices({ musteriTipi: 'bayi', publicPrices: false }), true)
  assert.equal(canSeePrices({ musteriTipi: 'xml_musteri', publicPrices: false }), true)
  assert.equal(canSeePrices({ isAdmin: true, publicPrices: false }), true)
})

test('fiyat verilmezse Google ürün bilgisinde teklif/fiyat bulunmaz', () => {
  const ld = productJsonLd({ name: 'Pul Biber', price: null, inStock: true, url: 'https://www.efsanebaharat.com/urun/x' })
  assert.equal(ld.offers, undefined)
  assert.ok(!JSON.stringify(ld).includes('price'))
})

test('mağaza sayfaları stok tablosundan ham fiyat kolonunu okumaz', () => {
  // Anonim rolün fiyat kolonu yetkisi yoktur; select('*') ziyaretçide hata verir.
  for (const file of ['src/pages/UrunDetay.tsx', 'src/pages/EnCokSatan.tsx']) {
    const source = readFileSync(path.join(root, file), 'utf8')
    assert.ok(!/from\('urun_stoklari'\)\.select\('\*'\)/.test(source), file)
    assert.ok(source.includes('loadViewerPrices('), file)
  }
  const { STOREFRONT_STOCK_COLUMNS } = load('src/lib/stock-prices.ts')
  assert.ok(!/\bfiyat\b/.test(STOREFRONT_STOCK_COLUMNS))
})
