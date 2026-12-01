import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(import.meta.url)('typescript')
const code = ts.transpileModule(readFileSync(path.join(root, 'src/lib/contact-form.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText
const mod = { exports: {} }
new Function('exports', 'module', code)(mod.exports, mod)
const { validateGuestContact, whatsappHref, GUEST_CONTACT_TOPICS } = mod.exports

const ok = { ad: 'Ayşe', email: 'a@example.test', telefon: '', konu: 'Bayilik', mesaj: 'Bilgi almak istiyorum.' }

test('girişsiz iletişim formu doğrulaması sunucu kurallarıyla aynı', () => {
  assert.deepEqual(validateGuestContact(ok), {})
  assert.deepEqual(validateGuestContact({ ...ok, telefon: '0532 000 00 00' }), {})
  const bad = validateGuestContact({ ad: 'A', email: 'x', telefon: 'abc', konu: 'Reklam', mesaj: 'kısa' })
  assert.deepEqual(Object.keys(bad).sort(), ['ad', 'email', 'konu', 'mesaj', 'telefon'])
  assert.ok(validateGuestContact({ ...ok, mesaj: 'x'.repeat(2001) }).mesaj)
  assert.deepEqual([...GUEST_CONTACT_TOPICS], ['Genel Sorular', 'Sipariş Takibi', 'İade/Değişim', 'Bayilik', 'Teknik Destek', 'Öneriler'])
})

test('WhatsApp bağlantısı hazır mesajla açılır', () => {
  assert.equal(whatsappHref('905469542520'), 'https://wa.me/905469542520?text=Merhaba%2C%20Efsane%20Baharat%20sitesinden%20yaz%C4%B1yorum.')
})
