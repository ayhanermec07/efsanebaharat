import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const ts = createRequire(import.meta.url)('typescript')
const source = readFileSync(new URL('../src/lib/second-xml-list.ts', import.meta.url), 'utf8')
const module = { exports: {} }
new Function('exports', 'module', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(module.exports, module)
const { parseSecondListPercent } = module.exports

test('yüzde Türkçe virgülle okunur, boş alan listeyi kapatır', () => {
  assert.deepEqual(parseSecondListPercent(' 10 '), { value: 10 })
  assert.deepEqual(parseSecondListPercent('12,5'), { value: 12.5 })
  assert.deepEqual(parseSecondListPercent(''), { value: null })
})

test('sıfır, eksi, aşırı veya bozuk yüzde reddedilir', () => {
  for (const input of ['0', '-5', '501', '1,234', '1e2', 'on', '%10']) assert.ok(parseSecondListPercent(input).error, input)
})
