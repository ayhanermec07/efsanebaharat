import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import * as paths from '../src/lib/seo-paths.mjs'
const ts = createRequire(import.meta.url)('typescript')
const code = ts.transpileModule(readFileSync(new URL('../src/lib/vitrin.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const module = { exports: {} }
new Function('exports', 'module', 'require', code)(module.exports, module, () => paths)
const { DEFAULT_VITRIN, emptySlide, readVitrin, siteLink, shortTitle, slideProductPath, visibleSlides, vitrinProblems, VITRIN_LIMIT } = module.exports
const urunId = '00000000-0000-4000-8000-000000000050'

test('Hazır üçlü kayıttan aynen okunur, bozuk kayıt boş döner', () => {
  assert.deepEqual(readVitrin(JSON.parse(JSON.stringify(DEFAULT_VITRIN))), DEFAULT_VITRIN)
  for (const value of [null, undefined, {}, 'x', [null, 5, { baslik: 'Adsız' }]]) assert.deepEqual(readVitrin(value), [])
  assert.equal(readVitrin(Array.from({ length: 30 }, (_, i) => ({ ...DEFAULT_VITRIN[0], id: String(i) }))).length, VITRIN_LIMIT)
})
test('Uzun ürün adı kelime bölünmeden kısalır', () => {
  assert.equal(shortTitle('Dr Floya Sirkengebin Sirkesi 500 ml'), 'Dr Floya Sirkengebin')
  assert.equal(shortTitle('Gonca Gül'), 'Gonca Gül')
  assert.equal(shortTitle('a'.repeat(40)), 'a'.repeat(24))
})
test('Site dışı ve tehlikeli adresler kabul edilmez', () => {
  assert.equal(siteLink(' https://www.efsanebaharat.com/urunler?marka=1 '), '/urunler?marka=1')
  assert.equal(siteLink('https://efsanebaharat.com'), '/')
  assert.equal(siteLink(''), '')
  for (const value of ['https://example.com', 'javascript:alert(1)', '//example.com', '/\\example.com', 'urunler', 'https://efsanebaharat.com.example.com/x']) assert.equal(siteLink(value), null, value)
  const [slide] = readVitrin([{ ...DEFAULT_VITRIN[0], baglanti: 'javascript:alert(1)' }])
  assert.equal(slide.baglanti, '')
  assert.deepEqual(readVitrin([{ ...DEFAULT_VITRIN[0], gorsel: 'javascript:alert(1)' }]), [])
})
test('Gizli ve satıştan kalkan ürün görünmez, hiç kalmazsa hazır üçlü gelir', () => {
  const product = { ...DEFAULT_VITRIN[0], id: 'p', urunId }
  const hidden = { ...DEFAULT_VITRIN[1], aktif: false }
  assert.deepEqual(visibleSlides([product, hidden, DEFAULT_VITRIN[2]], null).map(row => row.id), ['p', 'gul'])
  assert.deepEqual(visibleSlides([product, hidden, DEFAULT_VITRIN[2]], []).map(row => row.id), ['gul'])
  assert.deepEqual(visibleSlides([product], [urunId]).map(row => row.id), ['p'])
  assert.deepEqual(visibleSlides([product], []), DEFAULT_VITRIN)
})
test('Ürün seçiliyse sayfasına, değilse aramaya gider', () => {
  assert.equal(slideProductPath({ ...DEFAULT_VITRIN[0], urunId }), `/urun/pul-biber-${urunId}`)
  assert.equal(slideProductPath(DEFAULT_VITRIN[0]), '/urunler?q=pul%20biber')
})
test('Eksik banner kaydedilemez', () => {
  assert.equal(vitrinProblems(emptySlide('x')).length, 3)
  assert.deepEqual(vitrinProblems(DEFAULT_VITRIN[0]), [])
  assert.equal(vitrinProblems({ ...DEFAULT_VITRIN[0], baglanti: 'https://example.com' }).length, 1)
})
