import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const ts = createRequire(import.meta.url)('typescript')
const stockPrices = (() => {
  const code = ts.transpileModule(fs.readFileSync(new URL('../src/lib/stock-prices.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const module = { exports: {} }
  new Function('exports', 'module', 'require', code)(module.exports, module, () => ({}))
  return module.exports
})()
async function loadProduct(product, stocks=[{ id: 'stock', fiyat:10, stok_grubu: 'hepsi', min_siparis_miktari: 1 }], user = null) {
  const source = fs.readFileSync(new URL('../src/pages/UrunDetay.tsx', import.meta.url), 'utf8')
  const ast = ts.createSourceFile('UrunDetay.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let loader
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'loadUrun') loader = node.initializer.arguments[0].getText(ast)
    ts.forEachChild(node, visit)
  }
  visit(ast)
  const code = ts.transpileModule(`const run = ${loader}`, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
  const calls = []
  const state = { product: null, loadState: null, loading: null }
  const client = { rpc: async (name, args) => {
    calls.push(`rpc:${name}`)
    assert.deepEqual(args, { p_urun_ids: ['product'] })
    // Sunucu yalnız geçerli fiyatlı satırları döndürür; testte ham değer aynen iletilir.
    return { data: stocks.map((stock) => ({ id: stock.id, urun_id: 'product', fiyat: stock.fiyat })), error: null }
  }, from(table) {
    let nullId = false
    calls.push(table)
    const query = {
      select() { return query },
      eq(column, value) { if (column === 'id' && value == null) nullId = true; return query },
      order() { return query },
      maybeSingle: async () => result(),
      then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject) },
    }
    const result = () => nullId ? { data: null, error: { message: 'invalid UUID null' } } : {
      data: table === 'urunler' ? product : table === 'urun_stoklari' ? stocks : table === 'urun_gorselleri' ? [] : { id: 'metadata' }, error: null,
    }
    return query
  } }
  const run = new Function('id','musteriData','supabase','publicSupabase','user','requestSequence','setLoading','setLoadState','setUrun','setSecilenStok','setSecilenGorsel','setMiktar','loadViewerPrices','attachViewerPrices','STOREFRONT_STOCK_COLUMNS','PRODUCT_PUBLIC_COLUMNS',code+'; return run')(
    'product', null, client, { rpc: client.rpc }, user, { current: 0 }, value => { state.loading = value }, value => { state.loadState = value }, value => { state.product = value }, () => {}, () => {}, () => {},
    stockPrices.loadViewerPrices, stockPrices.attachViewerPrices, stockPrices.STOREFRONT_STOCK_COLUMNS, stockPrices.PRODUCT_PUBLIC_COLUMNS,
  )
  await run()
  return { state, calls }
}

test('kategori veya marka olmadan ürün detayı ve stok seçenekleri yüklenir', async () => {
  const { state, calls } = await loadProduct({ id: 'product', urun_adi: 'Ürün', kategori_id: null, marka_id: null })
  assert.equal(state.loadState, 'ready')
  assert.equal(state.loading, false)
  assert.equal(state.product.urun_stoklari.length, 1)
  assert.equal(state.product.publicOffer, true)
  assert.equal(state.product.kategoriler, null)
  assert.equal(state.product.markalar, null)
  assert.ok(!calls.includes('kategoriler') && !calls.includes('markalar'))
  assert.ok(calls.includes('rpc:viewer_stock_prices'), 'fiyat izleyiciye göre sunucudan alınır')
})

test('oturum fiyatı herkese açık teklif olarak işaretlenmez', async () => {
  const { state } = await loadProduct({ id: 'product' }, undefined, { id: 'bayi' })
  assert.equal(state.product.publicOffer, false)
  assert.equal(state.product.urun_stoklari.length, 1)
})

test('atanmış kategori ve marka normal olarak yüklenir', async () => {
  const kategoriler = { id: 'category' }, markalar = { id: 'brand' }
  const { state, calls } = await loadProduct({ id: 'product', kategori_id: 'category', marka_id: 'brand', kategoriler, markalar })
  assert.equal(state.loadState, 'ready')
  assert.deepEqual([state.product.kategoriler, state.product.markalar], [kategoriler, markalar])
  assert.equal(calls.filter(name => name === 'urunler').length, 1, 'kategori ve marka ürünle aynı istekte gelir')
  assert.ok(!calls.includes('kategoriler') && !calls.includes('markalar'))
})

test('sıfır, eksik ve sonsuz fiyatlı varyant ürün detayından seçilemez',async()=>{
 const {state}=await loadProduct({id:'product'},[0,null,undefined,Infinity,NaN,-1,29.5].map((fiyat,i)=>({id:`s${i}`,urun_id:'product',fiyat,stok_grubu:'hepsi'})))
 assert.deepEqual(state.product.urun_stoklari.map(x=>x.fiyat),[29.5])
})
