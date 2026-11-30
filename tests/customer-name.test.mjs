import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(import.meta.url)('typescript')
const code = ts.transpileModule(readFileSync(path.join(root, 'src/lib/customer-name.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const module = { exports: {} }
new Function('exports', 'module', code)(module.exports, module)
const { customerDisplayName, namePart } = module.exports

test('"Bilinmiyor" yer tutucusu gerçek isim gibi gösterilmez', () => {
  assert.equal(customerDisplayName({ ad: 'Bilinmiyor', soyad: 'Bilinmiyor' }), '')
  assert.equal(customerDisplayName({ ad: 'BİLİNMİYOR', soyad: '' }), '')
  assert.equal(namePart('  bilinmiyor '), '')
  assert.equal(customerDisplayName({ ad: 'Ayşe', soyad: 'Yılmaz' }), 'Ayşe Yılmaz')
  assert.equal(customerDisplayName({ ad: 'Ayşe', soyad: 'Bilinmiyor' }), 'Ayşe')
  assert.equal(customerDisplayName(null), '')
})
