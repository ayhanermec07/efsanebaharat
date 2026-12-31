// Derleme sonrası ön-üretim: arama motorları ve yapay zekâ botları için her ürün, kategori,
// yasal metin ve ana sayfa için kendi başlığı, açıklaması, kanonik adresi, yapısal verisi
// (JSON-LD) ve okunabilir içeriği olan statik HTML üretir. Ziyaretçide React uygulaması
// açılınca bu içerik uygulamayla değiştirilir. Ayrıca sitemap.xml, llms.txt, 404.html,
// spa.html ve eski /urun/<uuid> adresleri için nginx 301 yönlendirmelerini yazar.
// Yapılandırılmış mağaza kataloğu okunamazsa boş bir sürüm üretmek yerine derleme durur.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { categoryPathMap, displayName, productPath } from '../src/lib/seo-paths.mjs'

export const SITE = 'https://www.efsanebaharat.com'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PAGE_LIMIT = 48
const MAX_PAGES = 400

function loadTs(file) {
  const ts = createRequire(import.meta.url)('typescript')
  const code = ts.transpileModule(readFileSync(path.join(ROOT, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const mod = { exports: {} }
  new Function('exports', 'module', code)(mod.exports, mod)
  return mod.exports
}

const { offerAvailability, publicProductOffer, publicProductDescription, productSnippet } = loadTs('src/lib/product-offer.ts')
const { imageSources, productDetailSizes, recipeDetailSizes } = loadTs('src/utils/media.ts')
const { PUBLIC_PRICES_ENABLED } = loadTs('src/lib/price-visibility.ts')

export const esc = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const jsonLd = (data) => `<script type="application/ld+json" data-prerender>${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
const money = (value) => `₺${Number(value).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function unitLabel(stock) {
  const amount = Number(stock.birim_adedi) || 1
  const unit = String(stock.birim_adedi_turu || stock.birim_turu || '').toLowerCase()
  if (unit === 'kg' || unit === 'kilogram') return `${amount} kg`
  if (unit === 'gr' || unit === 'gram') return amount >= 1000 && amount % 1000 === 0 ? `${amount / 1000} kg` : `${amount} gr`
  return `${amount} ${unit === 'adet' || !unit ? 'adet' : unit}`
}

function absoluteImage(url, supabaseUrl) {
  if (!url) return null
  let value = String(url)
  if (value.startsWith('http://')) value = `https://${value.slice(7)}`
  if (value.startsWith('https://')) return value
  if (value.startsWith('/storage/') && supabaseUrl) return `${supabaseUrl}${value}`
  if (value.startsWith('/')) return `${SITE}${value}`
  return null
}

export function productImage(product, supabaseUrl) {
  const gallery = [...(product.urun_gorselleri || [])].sort((a, b) => (a.sira_no ?? 0) - (b.sira_no ?? 0))
  return absoluteImage(gallery[0]?.gorsel_url || product.ana_gorsel_url, supabaseUrl)
}

function productImages(product, supabaseUrl) {
  const gallery = [...(product.urun_gorselleri || [])].sort((a, b) => (a.sira_no ?? 0) - (b.sira_no ?? 0))
  const urls = [productImage(product, supabaseUrl), ...gallery.map((g) => absoluteImage(g.gorsel_url, supabaseUrl))]
  return [...new Set(urls.filter(Boolean))]
}

function publicPackages(product) {
  return (product.urun_stoklari || []).filter(stock => Number.isFinite(Number(stock.fiyat)) && Number(stock.fiyat) > 0)
    .sort((a, b) => String(a.id ?? '').localeCompare(String(b.id ?? '')))
}

export function productOffers(product, url, available) {
  const selected = publicPackages(product)[0]
  if (!selected || !PUBLIC_PRICES_ENABLED) return undefined
  return publicProductOffer(Number(selected.fiyat), url, offerAvailability(selected, available))
}

function breadcrumbLd(items) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, index) => ({ '@type': 'ListItem', position: index + 1, name: entry.name, item: entry.url })),
  }
}

function categoryTrail(categories, id) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const trail = []
  let current = byId.get(id)
  const seen = new Set()
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    trail.unshift(current)
    current = current.ust_kategori_id ? byId.get(current.ust_kategori_id) : null
  }
  return trail
}

function branchIds(categories, id) {
  const ids = new Set([id])
  let grew = true
  while (grew) {
    grew = false
    for (const c of categories) if (c.ust_kategori_id && ids.has(c.ust_kategori_id) && !ids.has(c.id)) { ids.add(c.id); grew = true }
  }
  return ids
}

// Şablondaki <head> ve <div id="root"> içeriğini sayfaya göre doldurur.
export function renderPage(template, { title, description, canonical, robots = 'index,follow', image, type = 'website', ld = [], body = '', preload = [] }) {
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" data-prerender />`,
    `<meta name="robots" content="${robots}" data-prerender />`,
    canonical ? `<link rel="canonical" href="${esc(canonical)}" data-prerender />` : '',
    `<meta property="og:site_name" content="Efsane Baharat" data-prerender />`,
    `<meta property="og:locale" content="tr_TR" data-prerender />`,
    `<meta property="og:type" content="${type}" data-prerender />`,
    `<meta property="og:title" content="${esc(title)}" data-prerender />`,
    `<meta property="og:description" content="${esc(description)}" data-prerender />`,
    canonical ? `<meta property="og:url" content="${esc(canonical)}" data-prerender />` : '',
    `<meta property="og:image" content="${esc(image || `${SITE}/logos/efsane-baharat-paylasim.png`)}" data-prerender />`,
    `<meta name="twitter:card" content="summary_large_image" data-prerender />`,
    // data-prerender taşımaz: uygulama açılırken silinirse yükleme boşa gider.
    ...preload,
    ...ld.map(jsonLd),
  ].filter(Boolean).join('\n  ')
  return template
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta name="description"[^>]*>\s*/, '')
    .replace('</head>', `  ${head}\n</head>`)
    // Ziyaretçide uygulama açılana kadar bu düz içerik gizli tutulur (aksi halde bir anlığına
    // yazılar/fiyatlar görünüp kaybolur). Botlar HTML'i olduğu gibi okur; JavaScript'i
    // çalışmayan tarayıcıda içerik 3 sn sonra görünür hale gelir.
    .replace('<div id="root"></div>', `<div id="root"><style>@keyframes prerender-show{to{visibility:visible}}.prerender{visibility:hidden;animation:prerender-show 0s 3s forwards}</style><div class="prerender" style="max-width:72rem;margin:0 auto;padding:1rem;font-family:system-ui,sans-serif;line-height:1.5">${body}</div></div>`)
}

// Uygulamanın ilk görüntüsü için sayfanın kendi verisi (src/lib/embedded-data.ts okur).
const embed = (id, data) => `<script type="application/json" id="${id}">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
const recipeCard = ({ id, slug, ad, kategori, ozet, sure_dakika, porsiyon, gorsel_url }) => ({ id, slug, ad, kategori, ozet, sure_dakika, porsiyon, gorsel_url })

// Liste sayfasının ilk görseli veri beklenmeden indirilir. srcset/sizes sayfadaki <img> ile aynı olmalıdır.
function imagePreload(src, variant, sizes, media) {
  if (!src) return ''
  const { src: href, srcSet } = imageSources(src, variant, media.base, media.enabled)
  return `<link rel="preload" as="image" href="${esc(href)}"${srcSet ? ` imagesrcset="${esc(srcSet)}" imagesizes="${esc(sizes)}"` : ''} />`
}

// Sayfanın kendi kod parçası ve bağımlılıkları (Vite manifestinden).
export function pagePreloads(manifest, page) {
  const entry = Object.values(manifest).find((item) => item.isEntry)
  const loaded = new Set()
  const collect = (key, into) => {
    const item = manifest[key]
    if (!item || into.has(item.file)) return
    into.add(item.file)
    for (const next of item.imports || []) collect(next, into)
  }
  for (const key of entry?.imports || []) collect(key, loaded)
  if (entry) loaded.add(entry.file)
  const files = new Set()
  collect(`src/pages/${page}.tsx`, files)
  return [...files].filter((file) => !loaded.has(file)).map((file) => `<link rel="modulepreload" crossorigin href="/${esc(file)}" />`)
}

// Aynı kategoriden (yoksa markadan) sıradaki ürünler; halka biçiminde seçildiği için her ürün bağlantı alır.
export function similarProducts(products, limit = 6) {
  const result = new Map()
  const groups = new Map()
  for (const p of products) {
    const key = p.kategori_id ? `k:${p.kategori_id}` : p.marka_id ? `m:${p.marka_id}` : null
    if (key) groups.set(key, [...(groups.get(key) || []), p])
  }
  for (const group of groups.values()) group.forEach((p, i) => {
    result.set(p.id, Array.from({ length: Math.min(limit, group.length - 1) }, (_, n) => group[(i + n + 1) % group.length]))
  })
  return result
}

// Ziyaretçide gizli dururken bile indirilir; uygulamadaki <img> ile aynı srcset/sizes verildiği için aynı dosya
// bir kez iner. src botlar için asıl görseldir.
function mainImage(src, image, name, sizes, media) {
  if (!image) return ''
  const { srcSet } = imageSources(src, 'detail', media.base, media.enabled)
  return `<img src="${esc(image)}"${srcSet ? ` srcset="${esc(srcSet)}" sizes="${esc(sizes)}"` : ''} alt="${esc(name)}" width="480" height="480" style="max-width:100%;height:auto" />`
}

const nav = (links) => `<nav aria-label="Sayfa yolu"><ol style="display:flex;flex-wrap:wrap;gap:.5rem;list-style:none;padding:0">${links.map((l) => `<li><a href="${esc(l.path)}">${esc(l.name)}</a></li>`).join('<li>›</li>')}</ol></nav>`

function productListHtml(products, paths) {
  return `<ul>${products.map((p) => {
    const prices = (p.urun_stoklari || []).map((s) => Number(s.fiyat)).filter((x) => x > 0)
    const price = prices.length ? ` — ${prices.length > 1 ? `${money(Math.min(...prices))}'den başlayan` : money(prices[0])}` : ''
    return `<li><a href="${esc(paths.product(p))}">${esc(displayName(p.urun_adi))}</a>${esc(price)}</li>`
  }).join('')}</ul>`
}

export async function fetchCatalog({ supabaseUrl, anonKey, fetchImpl = fetch }) {
  const products = []
  let categories = []
  let brands = []
  let cursor = null
  const cursors = new Set()
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({ limit: String(PAGE_LIMIT), sirala: 'ad' })
    if (page === 0) query.set('meta', '1')
    if (cursor) query.set('imlec', cursor)
    const response = await fetchImpl(`${supabaseUrl}/functions/v1/public-catalog?${query}`, {
      headers: { apikey: anonKey }, signal: AbortSignal.timeout(30000),
    })
    if (!response.ok) throw new Error(`public-catalog ${response.status}`)
    const json = await response.json()
    const body = json?.data ?? json
    if (!Array.isArray(body?.urunler) || (page === 0 && !Array.isArray(body.kategoriler))) {
      throw new Error('public-catalog beklenen katalog verisini dönmedi')
    }
    if (page === 0) { categories = body.kategoriler || []; brands = body.markalar || [] }
    for (const p of body.urunler || []) if (p?.id) products.push(p)
    cursor = body.sonrakiImlec
    if (!cursor) break
    if (cursors.has(cursor) || page === MAX_PAGES - 1) throw new Error('public-catalog sayfalaması tamamlanamadı')
    cursors.add(cursor)
  }
  const unique = [...new Map(products.map((p) => [p.id, p])).values()]
  return { products: unique, categories, brands }
}

// Yayındaki tarifler. Okunamazsa derleme durur; aksi halde 50 sayfa sessizce Google'dan düşerdi.
export async function fetchRecipes({ supabaseUrl, anonKey, fetchImpl = fetch }) {
  const response = await fetchImpl(`${supabaseUrl}/rest/v1/tarifler?select=*&durum=eq.yayinda&order=sira.asc,ad.asc&limit=1000`, {
    headers: { apikey: anonKey }, signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`tarifler ${response.status}`)
  const rows = await response.json()
  if (!Array.isArray(rows)) throw new Error('tarifler beklenen veriyi dönmedi')
  return rows
}

async function fetchCommerce({ supabaseUrl, anonKey, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(`${supabaseUrl}/rest/v1/commerce_configuration?select=documents,shipping_mode,shipping_fee,free_shipping_threshold&id=eq.true`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }, signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) return {}
    const rows = await response.json()
    return rows?.[0] || {}
  } catch {
    return {}
  }
}

async function fetchProductSeoRows({ supabaseUrl, anonKey }, ids, route) {
  const rows = []
  for (let i = 0; i < ids.length; i += 100) {
    try {
      const path = route(ids.slice(i, i + 100).join(','))
      const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
        headers: { apikey: anonKey }, signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      rows.push(...await response.json())
    } catch {
      console.warn('[prerender] Ürün SEO verisi okunamadı, doğrulanamayan alanlar atlanıyor.')
      break
    }
  }
  return rows
}

export function buildSite({ template, products, categories, brands, recipes = [], availability = new Map(), commerce = {}, legalTexts = commerce.documents || {}, supabaseUrl = '',
  bestsellers = [], campaigns = null, updatedAt = new Map(), manifest = {}, media = { base: '', enabled: false } }) {
  const seo = loadTs('src/lib/seo.ts')
  const { merchantPolicy, publishedLegalText } = loadTs('src/lib/legal-documents.ts')
  const { businessInfo } = loadTs('src/lib/business-info.ts')
  const catPaths = categoryPathMap(categories)
  const paths = { product: (p) => productPath(p), category: (id) => catPaths.get(id) || '/urunler' }
  const files = new Map()
  const sitemap = []
  const feedItems = []
  const redirects = []

  const similar = similarProducts(products)
  const preloads = Object.fromEntries(['AnaSayfa', 'Urunler', 'KategoriSayfasi', 'UrunDetay', 'Tarif', 'Tarifler', 'EnCokSatan'].map((name) => [name, pagePreloads(manifest, name)]))

  const storefrontLd = (route) => seo.storefrontStructuredData(route, SITE, businessInfo)

  const roots = categories.filter((c) => !c.ust_kategori_id || !categories.some((x) => x.id === c.ust_kategori_id))
    .sort((a, b) => (a.sira_no ?? 0) - (b.sira_no ?? 0) || a.kategori_adi.localeCompare(b.kategori_adi, 'tr'))
  const categoryLinks = (list) => `<ul>${list.map((c) => `<li><a href="${esc(paths.category(c.id))}">${esc(c.kategori_adi)}</a></li>`).join('')}</ul>`

  // Ana sayfa
  const home = seo.publicPages['/']
  files.set('index.html', renderPage(template, {
    title: home.title, description: home.description, canonical: `${SITE}/`, ld: storefrontLd('/'),
    preload: [...preloads.AnaSayfa, '<link rel="preload" as="image" href="/artwork/vitrin/ova800.webp" media="(max-width: 767px)" />'],
    body: `<h1>${esc(seo.STORE_HEADING)}</h1>
<p>Efsane Baharat, Antalya Muratpaşa merkezli bir baharat ve doğal ürün toptancısıdır. Aktarlara, marketlere ve restoranlara toptan satış yapar; aynı ürünleri online mağazamızdan perakende olarak da satın alabilirsiniz. Baharatlar, kuru otlar, bitki çayları, tohumlar, doğal yağlar, sirkeler ve kişisel bakım ürünleri ürün yelpazemizdedir. Siparişler Türkiye'nin her yerine kargoyla gönderilir; kredi kartı, banka kartı ve havale/EFT ile ödeme yapılabilir.</p>
<p>Perakende müşterilerin yanında bayi ve toptan alıcılara da hizmet veriyoruz: onaylı bayiler toptan fiyatları görür ve bayi XML ürün akışını kullanabilir. Bilgi için <a href="/bize-ulasin">iletişim sayfamızdan</a> yazabilirsiniz.</p>
<h2>Kategoriler</h2>${categoryLinks(roots)}
<h2>Ürünler</h2>${productListHtml(products.slice(0, 60), paths)}<p><a href="/urunler">Tüm ürünleri gör</a></p>
<h2>İletişim</h2><p>${esc(businessInfo.address)} · Telefon: ${esc(businessInfo.phone)}</p>`,
  }))
  sitemap.push({ loc: `${SITE}/`, priority: '1.0' })

  // Tüm ürünler
  const all = seo.publicPages['/urunler']
  files.set('urunler/index.html', renderPage(template, {
    title: all.title, description: all.description, canonical: `${SITE}/urunler`, preload: preloads.Urunler,
    ld: storefrontLd('/urunler'),
    body: `${nav([{ name: 'Ana sayfa', path: '/' }, { name: 'Ürünler', path: '/urunler' }])}<h1>Tüm ürünler</h1><p>${esc(all.description)}</p><h2>Kategoriler</h2>${categoryLinks(roots)}<h2>Ürün listesi (${products.length})</h2>${productListHtml(products, paths)}`,
  }))
  sitemap.push({ loc: `${SITE}/urunler`, priority: '0.9' })

  // Tarif defteri: içerik yönetim panelinden (tarifler tablosu) gelir.
  const { durationText, ingredientText, recipeDescription, recipeJsonLd, recipeListJsonLd, recipeTitle } = loadTs('src/lib/recipe.ts')
  const productById = new Map(products.map((p) => [p.id, p]))
  const recipesByProduct = new Map()
  const recipePage = seo.publicPages['/tarifler']
  files.set('tarifler/index.html', renderPage(template, {
    title: recipePage.title, description: recipePage.description, canonical: `${SITE}/tarifler`, ld: recipes.length ? [recipeListJsonLd(recipes, SITE)] : [],
    preload: [...preloads.Tarifler, imagePreload(recipes[0]?.gorsel_url, 'card', '(min-width: 640px) 31vw, 90vw', media), embed('tarif-listesi', recipes.map(recipeCard))],
    body: `<h1>Tarif defteri</h1><p>${esc(recipePage.description)}</p><ul>${recipes.map(recipe => `<li><a href="/tarif/${esc(recipe.slug)}">${esc(recipe.ad)}</a>: ${esc(recipe.ozet)}</li>`).join('')}</ul>`,
  }))
  sitemap.push({ loc: `${SITE}/tarifler`, priority: '0.6' })
  for (const recipe of recipes) {
    const route = `/tarif/${recipe.slug}`
    const image = absoluteImage(recipe.gorsel_url, supabaseUrl)
    const tagged = (item) => item.urunler.map((id) => productById.get(id)).filter(Boolean)
    for (const id of new Set(recipe.malzemeler.flatMap((item) => item.urunler))) recipesByProduct.set(id, [...(recipesByProduct.get(id) || []), recipe])
    files.set(`${route.slice(1)}/index.html`, renderPage(template, {
      title: recipeTitle(recipe), description: recipeDescription(recipe), canonical: `${SITE}${route}`, image, type: 'article', ld: recipeJsonLd({ ...recipe, gorsel_url: image }, SITE),
      preload: [...preloads.Tarif, embed('tarif-verisi', recipe)],
      body: `${nav([{ name: 'Ana sayfa', path: '/' }, { name: 'Tarif defteri', path: '/tarifler' }, { name: recipe.ad, path: route }])}<h1>${esc(recipe.ad)}</h1><p>${esc(recipe.ozet)}</p>
${mainImage(recipe.gorsel_url, image, recipe.ad, recipeDetailSizes, media)}
<p>${durationText(recipe.sure_dakika)} · ${recipe.porsiyon} kişilik</p><h2>Malzemeler</h2><ul>${recipe.malzemeler.map(item => `<li>${esc(ingredientText(item))}${tagged(item).map((p, i) => `${i ? ', ' : ' — '}<a href="${esc(paths.product(p))}">${esc(displayName(p.urun_adi))}</a>`).join('')}</li>`).join('')}</ul>
<h2>Hazırlanışı</h2><ol>${recipe.adimlar.map(step => `<li>${esc(step)}</li>`).join('')}</ol>
${recipe.puf_noktasi ? `<h2>Püf noktası</h2><p>${esc(recipe.puf_noktasi)}</p>` : ''}${recipe.sorular.length ? `<h2>Sık sorulan sorular</h2>${recipe.sorular.map((q) => `<h3>${esc(q.soru)}</h3><p>${esc(q.cevap)}</p>`).join('')}` : ''}${recipe.gorsel_atif ? `<p>Fotoğraf: ${esc(recipe.gorsel_atif)}</p>` : ''}`,
    }))
    sitemap.push({ loc: `${SITE}${route}`, priority: '0.5', image, lastmod: recipe.updated_at })
  }

  // Diğer sabit sayfalar (içerik uygulamada yüklenir)
  for (const p of ['/en-cok-satan', '/kampanyalar', '/bize-ulasin']) {
    const page = seo.publicPages[p]
    // Aktif kampanya yoksa sayfa boştur: dizine ve site haritasına girmez. Okunamadıysa (null) eskisi gibi kalır.
    const indexable = p !== '/kampanyalar' || campaigns === null || campaigns.length > 0
    const listed = p === '/en-cok-satan' ? bestsellers : []
    const campaignHtml = p === '/kampanyalar' && campaigns?.length
      ? `<ul>${campaigns.map((c) => `<li><a href="/urunler?kampanya=${esc(c.id)}">${esc(c.ad)}</a>${c.aciklama ? `: ${esc(c.aciklama)}` : ''}</li>`).join('')}</ul>` : ''
    const itemList = listed.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', name: page.title.split(' | ')[0], numberOfItems: listed.length,
      itemListElement: listed.map((item, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${paths.product(item)}`, name: displayName(item.urun_adi) })) }] : []
    const body = p === '/bize-ulasin'
      ? `<h1>İletişim</h1><p>${esc(page.description)}</p><p>Adres: ${esc(businessInfo.address)}</p><p>Telefon: <a href="${esc(businessInfo.phoneHref)}">${esc(businessInfo.phone)}</a> · WhatsApp: <a href="https://wa.me/905469542520">0546 954 25 20</a></p>`
      : `<h1>${esc(page.title.split(' | ')[0])}</h1><p>${esc(page.description)}</p>${listed.length ? productListHtml(listed, paths) : ''}${campaignHtml}<p><a href="/urunler">Tüm ürünler</a></p>`
    files.set(`${p.slice(1)}/index.html`, renderPage(template, { title: page.title, description: page.description, canonical: `${SITE}${p}`, ld: [...storefrontLd(p), ...itemList], body,
      ...(indexable ? {} : { robots: 'noindex,follow' }), preload: p === '/en-cok-satan' ? preloads.EnCokSatan : [] }))
    if (indexable) sitemap.push({ loc: `${SITE}${p}`, priority: '0.6' })
  }

  // Kategoriler
  for (const category of categories) {
    const url = `${SITE}${paths.category(category.id)}`
    const trail = categoryTrail(categories, category.id)
    const ids = branchIds(categories, category.id)
    const list = products.filter((p) => p.kategori_id && ids.has(p.kategori_id))
    const children = categories.filter((c) => c.ust_kategori_id === category.id)
    const title = seo.categoryTitle(category.kategori_adi)
    const about = seo.categoryAbout(category.kategori_adi, category.aciklama)
    const description = seo.categoryDescription(category.kategori_adi, about)
    const crumbs = [{ name: 'Ana sayfa', path: '/' }, ...trail.map((c) => ({ name: c.kategori_adi, path: paths.category(c.id) }))]
    files.set(`${paths.category(category.id).slice(1)}/index.html`, renderPage(template, {
      title, description, canonical: url,
      preload: [...preloads.KategoriSayfasi, embed('kategori-listesi', categories.map((c) => trail.includes(c) ? c : { ...c, aciklama: null }))],
      ld: [
        breadcrumbLd(crumbs.map((c) => ({ name: c.name, url: `${SITE}${c.path}` }))),
        { '@context': 'https://schema.org', '@type': 'CollectionPage', name: category.kategori_adi, url, description,
          mainEntity: { '@type': 'ItemList', numberOfItems: list.length,
            itemListElement: list.slice(0, 100).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${paths.product(p)}`, name: displayName(p.urun_adi) })) } },
      ],
      body: `${nav(crumbs)}<h1>${esc(category.kategori_adi)}</h1><p>${esc(about || description)}</p>${children.length ? `<h2>Alt kategoriler</h2>${categoryLinks(children)}` : ''}<h2>${esc(category.kategori_adi)} ürünleri (${list.length})</h2>${list.length ? productListHtml(list, paths) : '<p>Bu kategoride şu an satışta ürün yok.</p>'}`,
    }))
    sitemap.push({ loc: url, priority: trail.length > 1 ? '0.7' : '0.8' })
  }

  // Ürünler
  const brandById = new Map(brands.map((b) => [b.id, b]))
  for (const p of products) {
    const pathName = paths.product(p)
    const name = displayName(p.urun_adi)
    const url = `${SITE}${pathName}`
    const image = productImage(p, supabaseUrl)
    const brand = p.markalar?.marka_adi || brandById.get(p.marka_id)?.marka_adi || null
    const category = p.kategori_id ? categories.find((c) => c.id === p.kategori_id) : null
    const trail = category ? categoryTrail(categories, category.id) : []
    const crumbs = [{ name: 'Ana sayfa', path: '/' }, ...trail.map((c) => ({ name: c.kategori_adi, path: paths.category(c.id) })), { name, path: pathName }]
    const own = publicProductDescription(p.aciklama, brand)
    const description = productSnippet(name, own, brand)
    const variants = publicPackages(p)
    const selected = variants[0]
    const offers = productOffers(p, url, availability.get(selected?.id))
    const productLd = { '@context': 'https://schema.org', '@type': 'Product', name, description, url }
    if (image) productLd.image = [image]
    if (brand) productLd.brand = { '@type': 'Brand', name: brand }
    if (category) productLd.category = trail.map((c) => c.kategori_adi).join(' > ')
    if (p.urun_kodu) productLd.sku = String(p.urun_kodu)
    if (selected && String(selected.birim_adedi_turu || selected.birim_turu).toLowerCase() !== 'adet') productLd.size = unitLabel(selected)
    if (offers) productLd.offers = offers
    files.set(`${pathName.slice(1)}/index.html`, renderPage(template, {
      title: `${name} | Efsane Baharat`, description, canonical: url, image, type: 'product',
      preload: preloads.UrunDetay,
      // Görselsiz üründe Product bilgisi yok: Google satıcı girişlerinde görsel zorunlu.
      ld: [...(image ? [productLd] : []), breadcrumbLd(crumbs.map((c) => ({ name: c.name, url: `${SITE}${c.path}` })))],
      body: `${nav(crumbs)}<h1>${esc(name)}</h1>${mainImage(image, image, name, productDetailSizes, media)}
${brand ? `<p>Marka: ${esc(brand)}</p>` : ''}${category ? `<p>Kategori: <a href="${esc(paths.category(category.id))}">${esc(category.kategori_adi)}</a></p>` : ''}
${variants.length ? `<h2>Seçenekler ve fiyatlar</h2><ul>${variants.map((s) => `<li>${esc(unitLabel(s))}: ${esc(money(s.fiyat))}</li>`).join('')}</ul><p>Fiyatlara KDV dahildir. Bayiler toptan fiyatları giriş yaptıktan sonra görür.</p>` : '<p>Bu ürün şu an satışta değil.</p>'}
${offers?.availability === 'https://schema.org/OutOfStock' ? '<p>Seçili paket için yeterli stok yok.</p>' : ''}
${own ? `<h2>Ürün açıklaması</h2><p>${esc(own)}</p>` : ''}
${recipesByProduct.has(p.id) ? `<h2>Bu ürünle yapılan tarifler</h2><ul>${recipesByProduct.get(p.id).slice(0, 6).map((r) => `<li><a href="/tarif/${esc(r.slug)}">${esc(r.ad)}</a></li>`).join('')}</ul>` : ''}
${similar.get(p.id)?.length ? `<h2>Benzer ürünler</h2>${productListHtml(similar.get(p.id), paths)}` : ''}`,
    }))
    if (pathName !== `/urun/${p.id}`) redirects.push([`/urun/${p.id}`, pathName])
    if (p.id === '1c114f0b-0f74-45cf-9eac-fd3d3066d280') redirects.push(['/product/cubuk-tarcin/', pathName])
    sitemap.push({ loc: url, priority: '0.6', image, lastmod: updatedAt.get(p.id) })
    // Google ürün akışı ürün sayfasıyla aynı veriden üretilir: fiyat, stok ve görsel tutarlı kalır.
    if (image && offers) feedItems.push({
      id: selected.id || p.id, title: name, description: own || description, link: url, image,
      extraImages: productImages(p, supabaseUrl).slice(1, 11), price: offers.price,
      inStock: offers.availability !== 'https://schema.org/OutOfStock', brand,
      productType: trail.map((c) => c.kategori_adi).join(' > '),
    })
  }

  // Yasal metinler
  for (const [route, label] of Object.entries(seo.legalPageTitles)) {
    const key = route.slice(1)
    const text = String(legalTexts[key] || '').trim()
    const description = seo.legalDescription(label)
    const paragraphs = text ? text.split(/\n{2,}/).map((t) => `<p>${esc(t.trim()).replace(/\n/g, '<br />')}</p>`).join('') : `<p>${esc(description)}</p>`
    const policy = publishedLegalText(text) && merchantPolicy(route, commerce, SITE)
    files.set(`${key}/index.html`, renderPage(template, { title: `${label} | Efsane Baharat`, description, canonical: `${SITE}${route}`, ld: policy ? [policy] : [], body: `<h1>${esc(label)}</h1>${paragraphs}` }))
    sitemap.push({ loc: `${SITE}${route}`, priority: '0.3' })
  }

  // Uygulama kabuğu (gizli sayfalar) ve gerçek 404 sayfası
  files.set('spa.html', template)
  files.set('404.html', renderPage(template, {
    title: 'Sayfa bulunamadı | Efsane Baharat', description: 'Aradığınız sayfa bulunamadı.', canonical: null, robots: 'noindex,follow',
    body: '<h1>Sayfa bulunamadı</h1><p><a href="/">Ana sayfaya dön</a> · <a href="/urunler">Tüm ürünler</a></p>',
  }))

  files.set('sitemap.xml', buildSitemapXml(sitemap))
  files.set('google-urun-akisi.xml', buildGoogleFeed(feedItems))
  files.set('llms.txt', buildLlmsTxt({ recipes, products, categories, roots, paths, businessInfo, seo }))
  return { files, redirects }
}

// Google Merchant Center ücretsiz listelemeleri için RSS 2.0 ürün akışı. Yalnız herkese açık
// perakende fiyatı ve görseli olan ürünler girer; barkodlar doğrulanmadığı için GTIN verilmez.
export function buildGoogleFeed(items) {
  const tag = (name, value) => `      <g:${name}>${esc(value)}</g:${name}>\n`
  const body = items.map((i) => '    <item>\n'
    + tag('id', i.id) + tag('title', String(i.title).slice(0, 150)) + tag('description', String(i.description).slice(0, 5000))
    + tag('link', i.link) + tag('image_link', i.image) + i.extraImages.map((u) => tag('additional_image_link', u)).join('')
    + tag('availability', i.inStock ? 'in_stock' : 'out_of_stock') + tag('price', `${i.price} TRY`) + tag('condition', 'new')
    + (i.brand ? tag('brand', i.brand) : '') + tag('identifier_exists', 'no')
    + (i.productType ? tag('product_type', i.productType) : '')
    + '    </item>\n').join('')
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n'
    + `    <title>Efsane Baharat</title>\n    <link>${SITE}/</link>\n    <description>Efsane Baharat perakende ürünleri</description>\n`
    + body + '  </channel>\n</rss>\n'
}

export function buildSitemapXml(entries) {
  const seen = new Set()
  const body = entries.filter((e) => !seen.has(e.loc) && seen.add(e.loc)).map((e) =>
    `  <url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${esc(String(e.lastmod).slice(0, 10))}</lastmod>` : ''}${e.image ? `<image:image><image:loc>${esc(e.image)}</image:loc></image:image>` : ''}</url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`
}

function buildLlmsTxt({ recipes, products, categories, roots, paths, businessInfo }) {
  const lines = [
    '# Efsane Baharat',
    '',
    '> Antalya Muratpaşa merkezli baharat ve doğal ürün toptancısı. Baharat, kuru ot, bitki çayı, tohum, doğal yağ ve kişisel bakım ürünlerini online perakende olarak ve bayilere toptan satar. Türkiye geneline kargo; kredi/banka kartı ve havale/EFT ile ödeme.',
    '',
    `- Web sitesi: ${SITE}/`,
    `- Adres: ${businessInfo.address}`,
    `- Telefon: ${businessInfo.phone} · WhatsApp: 0546 954 25 20`,
    `- İletişim formu: ${SITE}/bize-ulasin`,
    `- Ürün sayısı: ${products.length} · Kategori sayısı: ${categories.length}`,
    '- Perakende fiyatlar sitede KDV dahil gösterilir; onaylı bayiler toptan fiyat görür ve bayi XML ürün akışı kullanabilir.',
    '',
    '## Kategoriler',
    ...roots.map((c) => `- [${c.kategori_adi}](${SITE}${paths.category(c.id)})`),
    '',
    ...(recipes.length ? ['## Tarifler', `- [Tarif defteri](${SITE}/tarifler)`, ...recipes.map((r) => `- [${r.ad}](${SITE}/tarif/${r.slug}): ${r.ozet}`), ''] : []),
    '## Alışveriş bilgileri',
    `- [Teslimat ve kargo](${SITE}/teslimat-kargo)`,
    `- [İade, iptal ve cayma hakkı](${SITE}/iade-iptal-cayma)`,
    `- [Bayi ve toptan satış koşulları](${SITE}/b2b-satis-kosullari)`,
    `- [İşlem rehberi](${SITE}/islem-rehberi)`,
    '',
    '## Ürünler',
    `- [Tüm ürünler](${SITE}/urunler)`,
    `- [Site haritası](${SITE}/sitemap.xml)`,
    '',
  ]
  return lines.join('\n')
}

// Uygulamadaki "Çok satanlar" rafının sırası (src/lib/storefront-products.ts loadBestsellers):
// satış → panelden seçilen → son güncellenen görselli ürünler. Okunamazsa sayfa listesiz üretilir.
export async function fetchBestsellers({ supabaseUrl, anonKey, products, limit = 20, fetchImpl = fetch }) {
  const get = async (route, body) => {
    const response = await fetchImpl(`${supabaseUrl}/rest/v1/${route}`, {
      headers: { apikey: anonKey, ...(body && { 'content-type': 'application/json' }) }, signal: AbortSignal.timeout(20000),
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return response.json()
  }
  try {
    const sales = await get('rpc/popular_product_summary', { p_limit: limit })
    const picked = await get('onerilen_urunler?select=urun_id&manuel_secim=eq.true&order=goruntuleme_sirasi.asc')
    const recent = await get(`urunler?select=id&aktif_durum=eq.true&ana_gorsel_url=not.is.null&order=updated_at.desc&limit=${limit * 2}`)
    const byId = new Map(products.map((p) => [p.id, p]))
    const ids = new Set([...sales.map((r) => r.urun_id), ...picked.map((r) => r.urun_id), ...recent.map((r) => r.id)])
    return [...ids].map((id) => byId.get(id)).filter((p) => p && publicPackages(p).length).slice(0, limit)
  } catch (error) {
    console.warn(`[prerender] Çok satanlar okunamadı (${error.message}).`)
    return []
  }
}

// Kampanyalar sayfasının gösterdiği aktif kampanyalar; okunamazsa null (sayfa dizinde kalır).
export async function fetchCampaigns({ supabaseUrl, anonKey, fetchImpl = fetch, now = new Date().toISOString() }) {
  try {
    const response = await fetchImpl(`${supabaseUrl}/rest/v1/kampanyalar?select=id,ad,aciklama&aktif=eq.true&kapsam=neq.tum_urunler&baslangic_tarihi=lte.${now}&bitis_tarihi=gte.${now}`, {
      headers: { apikey: anonKey }, signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const rows = await response.json()
    return Array.isArray(rows) ? rows : null
  } catch (error) {
    console.warn(`[prerender] Kampanyalar okunamadı (${error.message}).`)
    return null
  }
}

export function buildRedirectsConf(redirects) {
  return redirects.map(([from, to]) => `location = ${from} { return 301 ${to}$is_args$args; }`).join('\n') + '\n'
}

async function main() {
  const dist = path.join(ROOT, 'dist')
  const template = readFileSync(path.join(dist, 'index.html'), 'utf8')
  const supabaseUrl = process.env.VITE_SUPABASE_URL || ''
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || ''
  let catalog = { products: [], categories: [], brands: [] }
  let commerce = {}
  let recipes = []
  if (supabaseUrl && anonKey) {
    catalog = await fetchCatalog({ supabaseUrl, anonKey })
    if (!catalog.products.length || !catalog.categories.length) throw new Error('[prerender] Üretim kataloğu boş.')
    commerce = await fetchCommerce({ supabaseUrl, anonKey })
    recipes = await fetchRecipes({ supabaseUrl, anonKey })
  } else {
    console.warn('[prerender] Supabase ayarı yok, yalnız sabit sayfalar yazılıyor.')
  }
  const lookup = { supabaseUrl, anonKey }
  const availabilityRows = await fetchProductSeoRows(lookup, catalog.products.flatMap(p => publicPackages(p).map(s => s.id)),
    ids => `rpc/stock_availability?p_stok_ids={${ids}}`)
  const availability = new Map(availabilityRows.map(row => [row.stok_id, row]))
  const connected = Boolean(supabaseUrl && anonKey)
  const updatedRows = connected ? await fetchProductSeoRows(lookup, catalog.products.map((p) => p.id), (ids) => `urunler?select=id,updated_at&id=in.(${ids})`) : []
  const manifestFile = path.join(dist, '.vite', 'manifest.json')
  const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {}
  rmSync(path.join(dist, '.vite'), { recursive: true, force: true })
  const { files, redirects } = buildSite({ template, ...catalog, recipes, availability, commerce, supabaseUrl, manifest,
    bestsellers: connected ? await fetchBestsellers({ ...lookup, products: catalog.products }) : [],
    campaigns: connected ? await fetchCampaigns(lookup) : null,
    updatedAt: new Map(updatedRows.map((row) => [row.id, row.updated_at])),
    media: { base: process.env.VITE_MEDIA_BASE_URL || '', enabled: process.env.VITE_MEDIA_TRANSFORMS === 'true' } })
  for (const [file, content] of files) {
    const target = path.join(dist, file)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  const nginxDir = path.join(ROOT, 'dist-nginx')
  mkdirSync(nginxDir, { recursive: true })
  writeFileSync(path.join(nginxDir, 'redirects.conf'), buildRedirectsConf(redirects))
  console.log(`[prerender] ${files.size} dosya, ${catalog.products.length} ürün, ${catalog.categories.length} kategori, ${redirects.length} yönlendirme.`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
