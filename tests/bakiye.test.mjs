import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const ts = createRequire(import.meta.url)('typescript')
const load = (file, stubs = {}) => {
  const exports = {}
  const source = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('exports', 'require', source)(exports, name => stubs[name] || {})
  return exports
}
const { formatPrice } = load('currency.ts')
const bakiye = load('bakiye.ts', { './currency': { formatPrice } })
const payment = load('payment-methods.ts')
const k = (id, alt_tutar, hediye_turu, hediye_degeri) => ({ id, ad: id, alt_tutar, hediye_turu, hediye_degeri })

test('tutar Türkçe yazımlarla okunur, belirsiz ve geçersiz değer reddedilir', () => {
  for (const [text, value] of [['1.000', 1000], ['1.000,50', 1000.5], ['1000,5', 1000.5], ['1000.50', 1000.5], ['1.000.000', 1_000_000], ['250 TL', 250]]) assert.equal(bakiye.tutarOku(text), value, text)
  for (const text of ['', '0', '-5', 'abc', '1,000,50', '10,555', '1.000.001', '1e3']) assert.equal(bakiye.tutarOku(text), null, text)
})

test('kampanya: 1.000 yükleyene 100 hediye; kademelerden yalnız en yükseği seçilir', () => {
  const kampanyalar = [k('a', 1000, 'tutar', 100), k('b', 2000, 'yuzde', 12.5), k('c', 5000, 'tutar', 500)]
  assert.equal(bakiye.hediyeHesapla(kampanyalar, 999.99), null)
  assert.equal(bakiye.hediyeHesapla(kampanyalar, 1000).hediye, 100)
  assert.equal(bakiye.hediyeHesapla(kampanyalar, 2000).hediye, 250)
  assert.deepEqual([bakiye.hediyeHesapla(kampanyalar, 5000).hediye, bakiye.hediyeHesapla(kampanyalar, 5000).kampanya.id], [625, 'b'])
  assert.equal(bakiye.hediyeHesapla([k('y', 1, 'yuzde', 10)], 100.05).hediye, 10.01)
  assert.equal(bakiye.hediyeHesapla([], 1000), null)
})

test('sunucu hata kodları Türkçe karşılığıyla, bilinmeyen hata yedek iletiyle gösterilir', () => {
  assert.match(bakiye.bakiyeHatasi({ message: 'BAKIYE_TALEP_SONUCLANDI' }, 'x'), /daha önce sonuçlanmış/)
  assert.equal(bakiye.bakiyeHatasi({ message: 'relation missing' }, 'Kaydedilemedi'), 'Kaydedilemedi')
})

test('bakiye ödemesi durum adları ödeme yöntemine göre yazılır', () => {
  assert.equal(payment.paymentStatusLabel('bakiye', 'odendi'), 'Bakiyeden ödendi')
  assert.equal(payment.paymentStatusLabel('bakiye', 'fis_kontrol_bekliyor'), 'Bakiyeden ayrıldı, onay bekliyor')
  assert.equal(payment.paymentStatusLabel('havale', 'odendi'), 'Ödendi')
  assert.ok(!payment.availablePaymentMethods({ havale_enabled: false, paytr_enabled: true }).includes('bakiye'))
})
