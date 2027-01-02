import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

function load(file, require) {
  const code = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }
  new Function('exports', 'module', 'require', code)(module.exports, module, require)
  return module.exports
}
const hierarchy = load('category-hierarchy.ts')
const { kampanyaSonucu, kapsamlariYukle, kampanyaBaslangici, kampanyaBitisi, kampanyaGunu } = load('campaign-discount.ts', () => hierarchy)

// Sunucu testiyle (supabase/tests/campaign-scope.test.mjs) aynı sepet: 1 × 10 TL + 2 × 10 TL.
const satirlar = [
  { urun_id: 'p1', kategori_id: 'ogutulmus', marka_id: 'a', birim_fiyat: 10, miktar: 1 },
  { urun_id: 'p2', kategori_id: 'sabunlar', marka_id: 'b', birim_fiyat: 10, miktar: 2 },
]
const kampanya = { id: 'k1', kapsam: 'tum_urunler', indirim_tipi: 'yuzde', indirim_degeri: 20, min_sepet_tutari: 0, max_indirim_tutari: null }
const indirim = kural => kampanyaSonucu({ ...kampanya, ...kural }, satirlar).indirim

test('sepet önizlemesi sunucuyla aynı kapsam ve tutar kuralını uygular', () => {
  assert.equal(indirim({}), 6)
  assert.equal(indirim({ kapsam: null }), 6)
  assert.equal(indirim({ kapsam: 'kategori', kategoriIds: ['baharatlar', 'ogutulmus'] }), 2)
  assert.equal(indirim({ kapsam: 'marka', marka_id: 'b' }), 4)
  assert.equal(indirim({ kapsam: 'secili_urunler', urunIds: ['p1'] }), 2)
  assert.equal(indirim({ kapsam: 'bilinmeyen' }), 0)
  assert.equal(indirim({ kapsam: 'marka', marka_id: 'a', indirim_tipi: 'tutar', indirim_degeri: 25 }), 10)
  assert.equal(indirim({ kapsam: 'marka', marka_id: 'a', min_sepet_tutari: 30 }), 2)
  assert.equal(indirim({ kapsam: 'marka', marka_id: 'b', max_indirim_tutari: 3 }), 3)
  assert.deepEqual(kampanyaSonucu({ ...kampanya, min_sepet_tutari: 31 }, satirlar), { indirim: 0, eksik: 1, urunVar: true })
  assert.deepEqual(kampanyaSonucu({ ...kampanya, kapsam: 'marka', marka_id: 'c' }, satirlar), { indirim: 0, eksik: 0, urunVar: false })
})

test('kapsam yüklemesi alt kategorileri ve yalnız o kampanyanın ürünlerini getirir', async () => {
  const tablo = {
    kategoriler: [{ id: 'baharatlar', ust_kategori_id: null }, { id: 'tane', ust_kategori_id: 'baharatlar' }, { id: 'ogutulmus', ust_kategori_id: 'tane' }],
    kampanya_urunler: [{ kampanya_id: 'k2', urun_id: 'p1' }, { kampanya_id: 'k3', urun_id: 'p2' }],
  }
  const client = { from: ad => { const q = { select: () => q, order: () => q, range: async () => ({ data: tablo[ad] }), in: async () => ({ data: tablo[ad] }) }; return q } }
  const [a, b] = await kapsamlariYukle(client, [{ ...kampanya, kapsam: 'kategori', kategori_id: 'baharatlar' }, { ...kampanya, id: 'k2', kapsam: 'secili_urunler' }])
  assert.deepEqual(a.kategoriIds, ['baharatlar', 'tane', 'ogutulmus'])
  assert.deepEqual(b.urunIds, ['p1'])
})

test('kampanya son günün sonuna kadar sürer ve panelde aynı gün görünür', () => {
  assert.equal(new Date(kampanyaBitisi('2027-01-10')).toISOString(), '2027-01-10T20:59:59.000Z')
  for (const gun of [kampanyaBaslangici('2027-01-10'), kampanyaBitisi('2027-01-10'), '2027-01-10T00:00:00+00:00']) {
    assert.equal(kampanyaGunu(new Date(gun).toISOString()), '2027-01-10')
  }
  assert.equal(kampanyaGunu(null), '')
})
