import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(import.meta.url)('typescript')
const code = ts.transpileModule(readFileSync(path.join(root, 'src/lib/retail-markup.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText
const mod = { exports: {} }
new Function('exports', 'module', code)(mod.exports, mod)
const { formatMarkup, markupPercent, markupSourceLabel, parseMarkup, ROUND_STEPS } = mod.exports

test('marj girişi Türkçe ondalıkla okunur ve sınırlar korunur', () => {
  assert.equal(parseMarkup('1,7'), 1.7)
  assert.equal(parseMarkup(' 2 '), 2)
  assert.equal(parseMarkup('1.255'), 1.255)
  assert.equal(parseMarkup('10'), 10)
  for (const bad of ['', '0,9', '10,5', '1,2345', 'abc', '-2', '1,7,1']) assert.equal(parseMarkup(bad), null, bad)
})

test('marj gösterimi ve kaynak etiketi', () => {
  assert.equal(formatMarkup(1.7), '1,7')
  assert.equal(formatMarkup('1.255'), '1,255')
  assert.equal(formatMarkup(2), '2,0')
  assert.equal(formatMarkup(null), '—')
  assert.equal(markupSourceLabel('marka'), 'Marka')
  assert.equal(markupSourceLabel('x'), '—')
  assert.equal(markupPercent(1.7), 70)
  assert.deepEqual([...ROUND_STEPS], [1, 5, 10, 100])
})
