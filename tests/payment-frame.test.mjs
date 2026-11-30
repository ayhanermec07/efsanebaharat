import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(import.meta.url)('typescript')
const code = ts.transpileModule(readFileSync(path.join(root, 'src/lib/frame-escape.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const module = { exports: {} }
new Function('exports', 'module', code)(module.exports, module)
const { escapePaymentFrame } = module.exports
const nginx = readFileSync(path.join(root, 'nginx/default.conf.template'), 'utf8')

test('PayTR iFrame bankanın 3D Secure sayfasına ve mağaza sonuç sayfasına geçebilir', () => {
  const policies = nginx.match(/Content-Security-Policy "[^"]+"/g)
  assert.ok(policies.length >= 2)
  for (const policy of policies) {
    assert.match(policy, /frame-src 'self' https:;/)
    assert.doesNotMatch(policy, /frame-src[^;]*\bhttp:/)
    assert.match(policy, /frame-ancestors 'self'/)
  }
  assert.doesNotMatch(nginx, /X-Frame-Options "DENY"/)
  assert.match(nginx, /X-Frame-Options "SAMEORIGIN"/)
})

test('sonuç sayfası çerçeve içindeyse üst pencerede açılır', () => {
  const opened = []
  const top = { location: { replace: (url) => opened.push(url) } }
  const framed = { self: {}, top, location: { href: 'https://www.efsanebaharat.com/odeme-basarili?order_id=1' } }
  assert.equal(escapePaymentFrame(framed), true)
  assert.deepEqual(opened, ['https://www.efsanebaharat.com/odeme-basarili?order_id=1'])

  const standalone = { location: { href: 'x' } }
  standalone.self = standalone
  standalone.top = standalone
  assert.equal(escapePaymentFrame(standalone), false)

  const blocked = { self: {}, top: { location: { replace() { throw new Error('cross-origin') } } }, location: { href: 'x' } }
  assert.equal(escapePaymentFrame(blocked), false)
})

test('ödeme sonuç sayfası çerçeveden çıkar', () => {
  assert.match(readFileSync(path.join(root, 'src/pages/OdemeBasarili.tsx'), 'utf8'), /escapePaymentFrame\(window\)/)
})
