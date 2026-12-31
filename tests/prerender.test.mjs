import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildRedirectsConf, buildSite, buildSitemapXml, fetchCatalog, productOffers, unitLabel, fetchBestsellers, fetchCampaigns, fetchRecipes, pagePreloads, similarProducts } from '../scripts/prerender.mjs'

const template = '<!doctype html><html lang="tr"><head><meta charset="UTF-8" />\n<meta name="description" content="eski" />\n<title>Efsane Baharat</title></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>'
const categories = [
  { id: 'c1', kategori_adi: 'Bitki Çayları', ust_kategori_id: null, sira_no: 1, aciklama: null },
  { id: 'c2', kategori_adi: 'Paketli Bitki Çayları', ust_kategori_id: 'c1', sira_no: 1, aciklama: 'Kurutulmuş ve paketlenmiş bitki çayları; demlik ve bardak için uygun, günlük tüketim.' },
]
const P1 = 'b5078a3b-df6f-4084-85b9-bf6b103a000c'
const P2 = '96c4c706-45aa-4559-af22-11a68e745870'

test('ürün teklifi seçilen paketin fiyatını ve asgari miktara yetecek stoku kullanır', () => {
  const url = 'https://www.efsanebaharat.com/urun/test'
  const stock = { fiyat: 1190, birim_turu: 'kg', birim_adedi: 1, min_siparis_miktari: 2 }
  const product = { urun_stoklari: [stock, { fiyat: 125, birim_turu: 'gr', birim_adedi: 100 }] }
  const availability = { stok_birimi: 'gr', musait_miktar: 1999 }
  const offer = productOffers(product, url, availability)
  assert.equal(offer.price, '1190.00')
  assert.equal(offer.availability, 'https://schema.org/OutOfStock')
  assert.equal(productOffers(product, url, { ...availability, musait_miktar: 2000 }).availability, 'https://schema.org/InStock')
  assert.equal(productOffers(product, url, { ...availability, musait_miktar: 0 }).availability, 'https://schema.org/OutOfStock')
  assert.equal(productOffers(product, url).availability, undefined)
})
const products = [
  { id: P1, urun_adi: 'Civan Perçemi Çayı <60 gr>', aciklama: 'Doğal bitki çayı.', kategori_id: 'c2', urun_kodu: 'CP60', markalar: { marka_adi: 'DR FLOYA' },
    ana_gorsel_url: 'https://images.efsanebaharat.com/a.jpg', urun_gorselleri: [], urun_stoklari: [{ fiyat: 150, birim_turu: 'adet', birim_adedi: 1 }] },
  { id: P2, urun_adi: 'Kekik', aciklama: '', kategori_id: 'c1', markalar: null, ana_gorsel_url: null, urun_gorselleri: [],
    urun_stoklari: [{ fiyat: 1190, birim_turu: 'kg', birim_adedi: 1 }, { fiyat: 125, birim_turu: 'gr', birim_adedi: 100 }] },
]
const site = buildSite({ template, products, categories, brands: [], legalTexts: { kvkk: 'Birinci paragraf.\n\nİkinci paragraf.' }, today: '2026-12-01' })
const page = (file) => site.files.get(file)
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json" data-prerender>(.*?)<\/script>/g)].map(m => JSON.parse(m[1]))

const tarif = { id: 'r1', slug: 'kisir', ad: 'Kısır', kategori: 'Pilav, meze ve salata', ozet: '2 su bardağı bulgura 1,5 su bardağı su konur.', sure_dakika: 35, porsiyon: 6,
  malzemeler: [{ olcu: '2 su bardağı', ad: 'ince <bulgur>', urunler: [] }, { olcu: '1 tatlı kaşığı', ad: 'kekik', urunler: [P2, 'silinmis-urun'] }], adimlar: ['2 su bardağı bulguru ıslatın.', 'Karıştırın.'],
  puf_noktasi: 'Bekletin.', sorular: [{ soru: 'Kaç bardak su?', cevap: '1,5 su bardağı.' }], gorsel_url: '/artwork/tarif/kisir.webp', gorsel_atif: 'Örnek Kişi, CC BY 4.0', gorsel_atif_url: 'https://example.test/foto',
  seo_baslik: '', seo_aciklama: '', durum: 'yayinda', sira: 10, created_at: '2026-12-30T10:00:00Z' }

test('tarif sayfası Google tarif bilgisini, ölçüleri ve ürün bağlantılarını taşır', () => {
  const { files } = buildSite({ template, products, categories, brands: [], recipes: [tarif] })
  const html = files.get('tarif/kisir/index.html'), [recipe, crumbs] = ld(html)
  assert.match(html, /<title>Kısır Tarifi \| Efsane Baharat<\/title>/)
  assert.equal(recipe['@type'], 'Recipe')
  assert.deepEqual(recipe.image, ['https://www.efsanebaharat.com/artwork/tarif/kisir.webp'])
  assert.deepEqual(recipe.recipeIngredient, ['2 su bardağı ince <bulgur>', '1 tatlı kaşığı kekik'])
  assert.equal(recipe.totalTime, 'PT35M')
  assert.equal(recipe.recipeInstructions.length, 2)
  assert.equal(recipe.aggregateRating, undefined)
  assert.equal(crumbs['@type'], 'BreadcrumbList')
  assert.ok(html.includes('ince &lt;bulgur&gt;') && html.includes(`href="/urun/kekik-${P2}"`) && html.includes('Örnek Kişi, CC BY 4.0'))
  assert.match(files.get(`urun/kekik-${P2}/index.html`), /Bu ürünle yapılan tarifler<\/h2><ul><li><a href="\/tarif\/kisir">/)
  assert.doesNotMatch(files.get(`urun/civan-percemi-cayi-60-gr-${P1}/index.html`), /Bu ürünle yapılan/)
  assert.equal(ld(files.get('tarifler/index.html'))[0].numberOfItems, 1)
  assert.match(files.get('sitemap.xml'), /tarif\/kisir<\/loc>[\s\S]*artwork\/tarif\/kisir\.webp/)
  assert.match(files.get('llms.txt'), /\[Kısır\]\(https:\/\/www\.efsanebaharat\.com\/tarif\/kisir\)/)
})

test('bir saati aşan tarif süresi saat ve dakika yazılır', () => {
  const { files } = buildSite({ template, products, categories, brands: [], recipes: [{ ...tarif, sure_dakika: 210 }] })
  assert.match(files.get('tarif/kisir/index.html'), /<p>3 sa 30 dk · 6 kişilik<\/p>/)
})

test('tarifler okunamazsa derleme durur', async () => {
  await assert.rejects(fetchRecipes({ supabaseUrl: 'https://x', anonKey: 'k', fetchImpl: async () => ({ ok: false, status: 500 }) }), /tarifler 500/)
  await assert.rejects(fetchRecipes({ supabaseUrl: 'https://x', anonKey: 'k', fetchImpl: async () => ({ ok: true, json: async () => ({}) }) }))
})

test('sitemap derleme tarihini sayfalara yazmaz', () => {
  const sitemap = buildSitemapXml([{ loc: 'https://www.efsanebaharat.com/urunler' }], '2026-12-08')
  assert.doesNotMatch(sitemap, /lastmod|priority/)
})

test('katalog barkodu doğrulanmış GTIN gibi yayınlanmaz', () => {
  const files = buildSite({ template, products, categories, brands: [], barcodes: new Map([[P1, '8680050691247']]) }).files
  assert.equal(ld(files.get(`urun/civan-percemi-cayi-60-gr-${P1}/index.html`))[0].gtin, undefined)
})

test('perakende politikaları yalnız yayımlanmış politika sayfasında, checkout eşiğiyle üretilir', () => {
  const text = 'Müşterilere yayımlanan perakende satış koşulları. '.repeat(4)
  const files = buildSite({ template, products, categories, brands: [],
    legalTexts: { 'teslimat-kargo': text, 'iade-iptal-cayma': text },
    commerce: { shipping_mode: 'flat', shipping_fee: 150, free_shipping_threshold: 750.01 }
  }).files
  const [shipping] = ld(files.get('teslimat-kargo/index.html'))
  const rates = shipping.hasShippingService.shippingConditions
  assert.deepEqual(rates.map(r => [r.orderValue.minValue, r.orderValue.maxValue, r.shippingRate.value]), [[0, 750, 150], [750.01, undefined, 0]])
  assert.ok(rates.every(r => r.shippingDestination.addressCountry === 'TR' && r.shippingRate.currency === 'TRY'))
  const [returns] = ld(files.get('iade-iptal-cayma/index.html'))
  assert.equal(returns.hasMerchantReturnPolicy.merchantReturnLink, 'https://www.efsanebaharat.com/iade-iptal-cayma')
  assert.equal(ld(page('teslimat-kargo/index.html')).length, 0)
  assert.equal(ld(files.get('b2b-satis-kosullari/index.html')).length, 0)
})

test('eski Çubuk Tarçın adresi yalnız güncel katalogda aynı ürün varsa doğrudan yönlenir', () => {
  const id = '1c114f0b-0f74-45cf-9eac-fd3d3066d280'
  const from = '/product/cubuk-tarcin/'
  const { redirects } = buildSite({ template, products: [{ id, urun_adi: 'Çubuk Tarçın' }], categories, brands: [] })
  assert.equal(new Map(redirects).get(from), `/urun/cubuk-tarcin-${id}`)
  assert.equal(new Map(site.redirects).has(from), false)
})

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

test('görselsiz ürün sayfası Google ürün bilgisi vermez, yalnız gezinti yolu kalır', () => {
  const [only] = ld(page(`urun/kekik-${P2}/index.html`))
  assert.equal(only['@type'], 'BreadcrumbList')
  assert.equal(ld(page(`urun/kekik-${P2}/index.html`)).length, 1)
})

test('çok seçenekli ürün ilk paketin teklifini ve tüm paket birimlerini gösterir', () => {
  const withImage = products.map((p) => p.id === P2 ? { ...p, ana_gorsel_url: 'https://images.efsanebaharat.com/k.jpg' } : p)
  const html = buildSite({ template, products: withImage, categories, brands: [] }).files.get(`urun/kekik-${P2}/index.html`)
  const [product] = ld(html)
  assert.equal(product.offers['@type'], 'Offer')
  assert.equal(product.offers.price, '1190.00')
  assert.equal(product.offers.availability, undefined)
  assert.equal(product.size, '1 kg')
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

test('katalog verilmeden sabit sayfalar test edilebilir; sayfalama tüm ürünleri toplar', async () => {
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

test('bozuk veri veya döngü kısmi üretim kataloğu olarak kabul edilmez', async () => {
  const options = { supabaseUrl: 'https://db.invalid', anonKey: 'k' }
  await assert.rejects(fetchCatalog({ ...options, fetchImpl: async () => Response.json({ data: {} }) }), /beklenen katalog/)
  await assert.rejects(fetchCatalog({
    ...options,
    fetchImpl: async () => Response.json({ data: { kategoriler: categories, urunler: products, sonrakiImlec: 'aynı' } })
  }), /sayfalaması tamamlanamadı/)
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

test('Google ürün akışı yalnız görselli ve fiyatlı ürünleri sayfadaki fiyatla verir', () => {
  const feed = page('google-urun-akisi.xml')
  assert.match(feed, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<rss version="2\.0" xmlns:g="http:\/\/base\.google\.com\/ns\/1\.0">/)
  const items = feed.match(/<item>[\s\S]*?<\/item>/g) || []
  assert.equal(items.length, 1, 'görselsiz Kekik akışa girmez')
  const [item] = items
  assert.ok(item.includes(`<g:link>https://www.efsanebaharat.com/urun/civan-percemi-cayi-60-gr-${P1}</g:link>`))
  assert.ok(item.includes('<g:title>Civan Perçemi Çayı &lt;60 gr&gt;</g:title>'), 'XML kaçışı yapılır')
  assert.ok(item.includes('<g:price>150.00 TRY</g:price>'))
  assert.ok(item.includes('<g:image_link>https://images.efsanebaharat.com/a.jpg</g:image_link>'))
  assert.ok(item.includes('<g:condition>new</g:condition>') && item.includes('<g:identifier_exists>no</g:identifier_exists>'))
  assert.ok(item.includes('<g:brand>DR FLOYA</g:brand>'))
  assert.ok(item.includes('<g:product_type>Bitki Çayları &gt; Paketli Bitki Çayları</g:product_type>'))
  assert.doesNotMatch(feed, /<g:gtin>/)
})

test('Google ürün akışında stok yetersizse ürün stokta yok olarak görünür', () => {
  const p = { ...products[0], urun_stoklari: [{ id: 's1', fiyat: 150, birim_turu: 'adet', birim_adedi: 1 }] }
  const feed = buildSite({ template, products: [p], categories, brands: [], availability: new Map([['s1', { stok_birimi: 'adet', musait_miktar: 0 }]]) }).files.get('google-urun-akisi.xml')
  assert.ok(feed.includes('<g:id>s1</g:id>') && feed.includes('<g:availability>out_of_stock</g:availability>'))
})

test('ürün sayfası benzer ürünlere bağlanır ve her ürün bağlantı alır', () => {
  const list = ['a', 'b', 'c'].map((id) => ({ id, kategori_id: 'k' }))
  const similar = similarProducts([...list, { id: 'tek', kategori_id: 'x' }, { id: 'yok' }], 1)
  assert.deepEqual(list.map((p) => similar.get(p.id).map((s) => s.id)), [['b'], ['c'], ['a']])
  assert.deepEqual([similar.get('tek'), similar.get('yok')], [[], undefined])
  const { files } = buildSite({ template, products: products.map((p) => ({ ...p, kategori_id: 'c1' })), categories, brands: [] })
  assert.match(files.get(`urun/kekik-${P2}/index.html`), /Benzer ürünler<\/h2><ul><li><a href="\/urun\/civan-percemi/)
  assert.doesNotMatch(page(`urun/kekik-${P2}/index.html`), /Benzer ürünler/)
})

test('çok satanlar hazır sayfada listelenir; kampanya yokken sayfa dizine girmez', () => {
  const build = (extra) => buildSite({ template, products, categories, brands: [], ...extra }).files
  const files = build({ bestsellers: [products[1]], campaigns: [] })
  assert.ok(files.get('en-cok-satan/index.html').includes(`/urun/kekik-${P2}`))
  assert.equal(ld(files.get('en-cok-satan/index.html'))[0].numberOfItems, 1)
  assert.match(files.get('kampanyalar/index.html'), /noindex,follow/)
  assert.doesNotMatch(files.get('sitemap.xml'), /kampanyalar/)
  const active = build({ campaigns: [{ id: 'k1', ad: 'Yaz <1>', aciklama: null }] })
  assert.match(active.get('kampanyalar/index.html'), /index,follow[\s\S]*kampanya=k1">Yaz &lt;1&gt;/)
  assert.match(active.get('sitemap.xml'), /kampanyalar/)
  assert.match(build({}).get('sitemap.xml'), /kampanyalar/, 'okunamayan kampanya sayfayı dizinden düşürmez')
})

test('site haritası yalnız gerçek güncellenme tarihini yazar', () => {
  const { files } = buildSite({ template, products, categories, brands: [], recipes: [{ ...tarif, updated_at: '2026-12-31T11:25:18Z' }], updatedAt: new Map([[P1, '2026-12-08T01:00:00Z']]) })
  const entry = (part) => files.get('sitemap.xml').split('\n').find((line) => line.includes(part))
  assert.match(entry('civan-percemi'), /<lastmod>2026-12-08<\/lastmod>/)
  assert.match(entry('/tarif/kisir'), /<lastmod>2026-12-31<\/lastmod>/)
  assert.doesNotMatch(entry(`kekik-${P2}`), /lastmod/)
})

test('sayfa kodu önden yüklenir, ana görsel uygulamayla aynı dosyadan iner', () => {
  const manifest = { 'index.html': { file: 'assets/index.js', isEntry: true, imports: ['_ortak'] }, _ortak: { file: 'assets/ortak.js' },
    'src/pages/UrunDetay.tsx': { file: 'assets/UrunDetay.js', imports: ['_ortak', 'index.html', '_kart'] }, _kart: { file: 'assets/kart.js' } }
  assert.deepEqual(pagePreloads(manifest, 'UrunDetay').map((l) => l.match(/href="([^"]+)/)[1]), ['/assets/UrunDetay.js', '/assets/kart.js'])
  assert.deepEqual(pagePreloads({}, 'UrunDetay'), [])
  const image = 'https://images.efsanebaharat.com/urun-gorselleri/a.jpg'
  const { files } = buildSite({ template, products: [{ ...products[0], ana_gorsel_url: image }], categories, brands: [], manifest, media: { base: 'https://images.efsanebaharat.com', enabled: true } })
  const img = files.get(`urun/civan-percemi-cayi-60-gr-${P1}/index.html`).match(/<img [^>]*>/)[0]
  assert.match(img, /srcset="[^"]*width=960[^"]*960w/)
  assert.ok(img.includes(`src="${image}"`) && img.includes(' sizes="(min-width: 1520px) 620px'))
  const html = buildSite({ template, products, categories, brands: [], recipes: [{ ...tarif, ozet: '</script><b>' }] }).files.get('tarif/kisir/index.html')
  assert.equal(JSON.parse(html.match(/id="tarif-verisi">(.*?)<\/script>/)[1]).ozet, '</script><b>', 'gömülü veri etiketi kapatamaz')
})

test('çok satanlar ve kampanyalar okunamazsa derleme sürer', async () => {
  const options = { supabaseUrl: 'https://db.invalid', anonKey: 'k', products, fetchImpl: async () => new Response('', { status: 500 }) }
  assert.deepEqual(await fetchBestsellers(options), [])
  assert.equal(await fetchCampaigns(options), null)
  const rows = await fetchBestsellers({ ...options, fetchImpl: async (url) => Response.json(String(url).includes('rpc/') ? [{ urun_id: P2 }] : String(url).includes('urunler?') ? [{ id: P1 }, { id: P2 }, { id: 'silinmis' }] : []) })
  assert.deepEqual(rows.map((p) => p.id), [P2, P1])
})
