import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildRedirectsConf, buildSite, fetchCatalog, unitLabel } from '../scripts/prerender.mjs'

const template = '<!doctype html><html lang="tr"><head><meta charset="UTF-8" />\n<meta name="description" content="eski" />\n<title>Efsane Baharat</title></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>'
const categories = [
  { id: 'c1', kategori_adi: 'Bitki Çayları', ust_kategori_id: null, sira_no: 1, aciklama: null },
  { id: 'c2', kategori_adi: 'Paketli Bitki Çayları', ust_kategori_id: 'c1', sira_no: 1, aciklama: 'Kurutulmuş ve paketlenmiş bitki çayları; demlik ve bardak için uygun, günlük tüketim.' },
]
const P1 = 'b5078a3b-df6f-4084-85b9-bf6b103a000c'
const P2 = '96c4c706-45aa-4559-af22-11a68e745870'
const products = [
  { id: P1, urun_adi: 'Civan Perçemi Çayı <60 gr>', aciklama: 'Doğal bitki çayı.', kategori_id: 'c2', urun_kodu: 'CP60', markalar: { marka_adi: 'DR FLOYA' },
    ana_gorsel_url: 'https://images.efsanebaharat.com/a.jpg', urun_gorselleri: [], urun_stoklari: [{ fiyat: 150, birim_turu: 'adet', birim_adedi: 1 }] },
  { id: P2, urun_adi: 'Kekik', aciklama: '', kategori_id: 'c1', markalar: null, ana_gorsel_url: null, urun_gorselleri: [],
    urun_stoklari: [{ fiyat: 1190, birim_turu: 'kg', birim_adedi: 1 }, { fiyat: 125, birim_turu: 'gr', birim_adedi: 100 }] },
]
const site = buildSite({ template, products, categories, brands: [], legalTexts: { kvkk: 'Birinci paragraf.\n\nİkinci paragraf.' }, today: '2026-12-01' })
const page = (file) => site.files.get(file)
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json" data-prerender>(.*?)<\/script>/g)].map(m => JSON.parse(m[1]))

test('ürün sayfası okunabilir adres, kendi başlığı, kanonik adres ve Google ürün verisi taşır', () => {
  const html = page(`urun/civan-percemi-cayi-60-gr-${P1}/index.html`)
  assert.ok(html, 'ürün sayfası üretildi')
  assert.match(html, /<title>Civan Perçemi Çayı &lt;60 gr&gt; \| Efsane Baharat<\/title>/)
  assert.equal((html.match(/<title>/g) || []).length, 1)
  assert.equal((html.match(/name="description"/g) || []).length, 1)
  assert.ok(html.includes(`<link rel="canonical" href="https://www.efsanebaharat.com/urun/civan-percemi-cayi-60-gr-${P1}" data-prerender />`))
  assert.match(html, /<h1>Civan Perçemi Çayı &lt;60 gr&gt;<\/h1>/)
  assert.match(html, /<script type="module" src="\/assets\/app.js">/, 'uygulama yine yüklenir')
  const [product, crumbs] = ld(html)
  assert.equal(product['@type'], 'Product')
  assert.equal(product.brand.name, 'DR FLOYA')
  assert.equal(product.offers.price, '150.00')
  assert.equal(product.offers.priceCurrency, 'TRY')
  assert.equal(product.category, 'Bitki Çayları > Paketli Bitki Çayları')
  assert.deepEqual(crumbs.itemListElement.map(i => i.name), ['Ana sayfa', 'Bitki Çayları', 'Paketli Bitki Çayları', 'Civan Perçemi Çayı <60 gr>'])
  assert.ok(!html.includes('<60 gr>'), 'HTML kaçışı yapılır')
})

test('çok seçenekli ürün fiyat aralığı ve birimleri gösterir', () => {
  const html = page(`urun/kekik-${P2}/index.html`)
  const [product] = ld(html)
  assert.equal(product.offers['@type'], 'AggregateOffer')
  assert.equal(product.offers.lowPrice, '125.00')
  assert.equal(product.offers.highPrice, '1190.00')
  assert.match(html, /1 kg: ₺1\.190,00/)
  assert.equal(unitLabel({ birim_turu: 'gr', birim_adedi: 1000 }), '1 kg')
})

test('kategori sayfası alt kategori ürünlerini, sayfa yolunu ve ürün listesini içerir', () => {
  const html = page('kategori/bitki-caylari/index.html')
  assert.match(html, /<title>Bitki Çayları Satın Al \| Efsane Baharat<\/title>/)
  assert.match(html, /Paketli Bitki Çayları/)
  assert.ok(html.includes(`/urun/civan-percemi-cayi-60-gr-${P1}`) && html.includes(`/urun/kekik-${P2}`))
  const [crumbs, collection] = ld(html)
  assert.equal(crumbs['@type'], 'BreadcrumbList')
  assert.equal(collection.mainEntity.numberOfItems, 2)
  assert.match(page('kategori/paketli-bitki-caylari/index.html'), /Kurutulmuş ve paketlenmiş/)
})

test('ana sayfa, yasal sayfa, 404 ve uygulama kabuğu doğru üretilir', () => {
  const home = page('index.html')
  assert.deepEqual(ld(home).map(x => x['@type']), ['WholesaleStore', 'WebSite'])
  assert.match(home, /Antalya/)
  assert.match(home, /href="\/kategori\/bitki-caylari"/)
  assert.match(page('kvkk/index.html'), /<p>Birinci paragraf\.<\/p><p>İkinci paragraf\.<\/p>/)
  assert.match(page('404.html'), /noindex,follow/)
  assert.doesNotMatch(page('404.html'), /rel="canonical"/)
  assert.equal(page('spa.html'), template)
})

test('sitemap, llms.txt ve eski adres yönlendirmeleri', () => {
  const sitemap = page('sitemap.xml')
  assert.ok(sitemap.includes(`<loc>https://www.efsanebaharat.com/urun/kekik-${P2}</loc>`))
  assert.ok(sitemap.includes('<loc>https://www.efsanebaharat.com/kategori/paketli-bitki-caylari</loc>'))
  assert.ok(sitemap.includes('<image:loc>https://images.efsanebaharat.com/a.jpg</image:loc>'))
  assert.ok(sitemap.includes('<loc>https://www.efsanebaharat.com/kvkk</loc>'))
  assert.doesNotMatch(sitemap, /\/sepet|\/admin/)
  const llms = page('llms.txt')
  assert.match(llms, /^# Efsane Baharat/)
  assert.ok(llms.includes('[Bitki Çayları](https://www.efsanebaharat.com/kategori/bitki-caylari)'))
  const conf = buildRedirectsConf(site.redirects)
  assert.ok(conf.includes(`location = /urun/${P2} { return 301 /urun/kekik-${P2}$is_args$args; }`))
})

test('katalog okunamazsa sabit sayfalarla devam edilir; sayfalama tüm ürünleri toplar', async () => {
  const empty = buildSite({ template, products: [], categories: [], brands: [] })
  assert.ok(empty.files.get('index.html') && empty.files.get('sitemap.xml') && empty.files.get('404.html'))
  let call = 0
  const fetchImpl = async (url) => {
    call += 1
    const first = !String(url).includes('imlec=')
    assert.equal(String(url).includes('meta=1'), first)
    return new Response(JSON.stringify({ data: first
      ? { urunler: [{ id: 'a' }], kategoriler: categories, markalar: [], sonrakiImlec: 'x' }
      : { urunler: [{ id: 'b' }, { id: 'a' }], sonrakiImlec: null } }))
  }
  const catalog = await fetchCatalog({ supabaseUrl: 'https://db.invalid', anonKey: 'k', fetchImpl })
  assert.equal(call, 2)
  assert.deepEqual(catalog.products.map(p => p.id), ['a', 'b'])
  assert.equal(catalog.categories.length, 2)
})

test('Docker derlemesi ön-üretimi ve yönlendirme dosyasını içerir; nginx bilinmeyen adrese 404 döner', () => {
  const docker = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8')
  const ignore = readFileSync(new URL('../.dockerignore', import.meta.url), 'utf8')
  const nginx = readFileSync(new URL('../nginx/default.conf.template', import.meta.url), 'utf8')
  assert.match(docker, /node scripts\/prerender\.mjs/)
  assert.match(docker, /redirects\.conf \/etc\/nginx\/snippets\/redirects\.conf/)
  assert.match(ignore, /^!scripts\/prerender\.mjs$/m)
  assert.match(nginx, /error_page 404 \/404\.html;/)
  assert.match(nginx, /include \/etc\/nginx\/snippets\/redirects\.conf;/)
  assert.match(nginx, /location \/urun\/ \{[\s\S]*?try_files \$uri\/index\.html =404;/)
  assert.doesNotMatch(nginx, /try_files \$uri \$uri\/ \/index\.html;/, 'eski her yola 200 kuralı kalmamalı')
  assert.match(nginx, /location = \/kategori\/pekmez-macun-ve-bal \{ return 301 \/kategori\/pekmez-macun-ve-suruplar/, 'adı değişen kategori yönlenir')
})
