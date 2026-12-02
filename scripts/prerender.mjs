// Derleme sonrası ön-üretim: arama motorları ve yapay zekâ botları için her ürün, kategori,
// yasal metin ve ana sayfa için kendi başlığı, açıklaması, kanonik adresi, yapısal verisi
// (JSON-LD) ve okunabilir içeriği olan statik HTML üretir. Ziyaretçide React uygulaması
// açılınca bu içerik uygulamayla değiştirilir. Ayrıca sitemap.xml, llms.txt, 404.html,
// spa.html ve eski /urun/<uuid> adresleri için nginx 301 yönlendirmelerini yazar.
// Katalog okunamazsa sabit sayfalarla devam eder; derleme bu yüzden ASLA başarısız olmaz.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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

export const esc = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const jsonLd = (data) => `<script type="application/ld+json" data-prerender>${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
const money = (value) => `₺${Number(value).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const clip = (text, max = 160) => {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 3).trimEnd()}...` : t
}

export function unitLabel(stock) {
  const amount = Number(stock.birim_adedi) || 1
  const unit = String(stock.birim_turu || '').toLowerCase()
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

export function productOffers(product, url) {
  const prices = (product.urun_stoklari || []).map((s) => Number(s.fiyat)).filter((p) => Number.isFinite(p) && p > 0)
  if (!prices.length) return null
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  const base = { priceCurrency: 'TRY', availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition', url }
  return prices.length > 1 && high > low
    ? { '@type': 'AggregateOffer', lowPrice: low.toFixed(2), highPrice: high.toFixed(2), offerCount: prices.length, ...base }
    : { '@type': 'Offer', price: low.toFixed(2), ...base }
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
export function renderPage(template, { title, description, canonical, robots = 'index,follow', image, type = 'website', ld = [], body = '' }) {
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
    image ? `<meta property="og:image" content="${esc(image)}" data-prerender />` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" data-prerender />`,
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
    if (page === 0) { categories = body.kategoriler || []; brands = body.markalar || [] }
    for (const p of body.urunler || []) if (p?.id) products.push(p)
    cursor = body.sonrakiImlec
    if (!cursor) break
  }
  const unique = [...new Map(products.map((p) => [p.id, p])).values()]
  return { products: unique, categories, brands }
}

async function fetchLegal({ supabaseUrl, anonKey, fetchImpl = fetch }) {
  try {
    const response = await fetchImpl(`${supabaseUrl}/rest/v1/commerce_configuration?select=documents&id=eq.true`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` }, signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) return {}
    const rows = await response.json()
    return rows?.[0]?.documents || {}
  } catch {
    return {}
  }
}

export function buildSite({ template, products, categories, brands, legalTexts = {}, supabaseUrl = '', today = new Date().toISOString().slice(0, 10) }) {
  const seo = loadTs('src/lib/seo.ts')
  const { businessInfo } = loadTs('src/lib/business-info.ts')
  const catPaths = categoryPathMap(categories)
  const paths = { product: (p) => productPath(p), category: (id) => catPaths.get(id) || '/urunler' }
  const files = new Map()
  const sitemap = []
  const redirects = []

  const store = {
    '@context': 'https://schema.org', '@type': 'WholesaleStore', '@id': `${SITE}/#store`,
    name: 'Efsane Baharat', url: `${SITE}/`, logo: `${SITE}/icon-512.png`, image: `${SITE}/icon-512.png`,
    description: seo.publicPages['/'].description,
    telephone: '+905320542520',
    address: { '@type': 'PostalAddress', streetAddress: 'Muratpaşa Mh. 561 Sk. Özmert Apt. No: 39/B', addressLocality: 'Muratpaşa', addressRegion: 'Antalya', addressCountry: 'TR' },
    areaServed: 'TR', priceRange: '₺₺', currenciesAccepted: 'TRY', paymentAccepted: 'Kredi kartı, Banka kartı, Havale/EFT',
  }
  const website = {
    '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Efsane Baharat', url: `${SITE}/`, inLanguage: 'tr-TR',
    potentialAction: { '@type': 'SearchAction', target: `${SITE}/urunler?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
  }

  const roots = categories.filter((c) => !c.ust_kategori_id || !categories.some((x) => x.id === c.ust_kategori_id))
    .sort((a, b) => (a.sira_no ?? 0) - (b.sira_no ?? 0) || a.kategori_adi.localeCompare(b.kategori_adi, 'tr'))
  const categoryLinks = (list) => `<ul>${list.map((c) => `<li><a href="${esc(paths.category(c.id))}">${esc(c.kategori_adi)}</a></li>`).join('')}</ul>`

  // Ana sayfa
  const home = seo.publicPages['/']
  files.set('index.html', renderPage(template, {
    title: home.title, description: home.description, canonical: `${SITE}/`, ld: [store, website],
    body: `<h1>Efsane Baharat — Antalya baharat ve doğal ürün toptancısı</h1>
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
    title: all.title, description: all.description, canonical: `${SITE}/urunler`,
    ld: [breadcrumbLd([{ name: 'Ana sayfa', url: `${SITE}/` }, { name: 'Ürünler', url: `${SITE}/urunler` }])],
    body: `${nav([{ name: 'Ana sayfa', path: '/' }, { name: 'Ürünler', path: '/urunler' }])}<h1>Tüm ürünler</h1><p>${esc(all.description)}</p><h2>Kategoriler</h2>${categoryLinks(roots)}<h2>Ürün listesi (${products.length})</h2>${productListHtml(products, paths)}`,
  }))
  sitemap.push({ loc: `${SITE}/urunler`, priority: '0.9' })

  // Diğer sabit sayfalar (içerik uygulamada yüklenir)
  for (const p of ['/en-cok-satan', '/kampanyalar', '/bize-ulasin']) {
    const page = seo.publicPages[p]
    const body = p === '/bize-ulasin'
      ? `<h1>İletişim</h1><p>${esc(page.description)}</p><p>Adres: ${esc(businessInfo.address)}</p><p>Telefon: <a href="${esc(businessInfo.phoneHref)}">${esc(businessInfo.phone)}</a> · WhatsApp: <a href="https://wa.me/905469542520">0546 954 25 20</a></p>`
      : `<h1>${esc(page.title.split(' | ')[0])}</h1><p>${esc(page.description)}</p><p><a href="/urunler">Tüm ürünler</a></p>`
    files.set(`${p.slice(1)}/index.html`, renderPage(template, { title: page.title, description: page.description, canonical: `${SITE}${p}`, ld: p === '/bize-ulasin' ? [store] : [], body }))
    sitemap.push({ loc: `${SITE}${p}`, priority: '0.6' })
  }

  // Kategoriler
  for (const category of categories) {
    const url = `${SITE}${paths.category(category.id)}`
    const trail = categoryTrail(categories, category.id)
    const ids = branchIds(categories, category.id)
    const list = products.filter((p) => p.kategori_id && ids.has(p.kategori_id))
    const children = categories.filter((c) => c.ust_kategori_id === category.id)
    const title = seo.categoryTitle(category.kategori_adi)
    const description = seo.categoryDescription(category.kategori_adi, category.aciklama)
    const crumbs = [{ name: 'Ana sayfa', path: '/' }, ...trail.map((c) => ({ name: c.kategori_adi, path: paths.category(c.id) }))]
    files.set(`${paths.category(category.id).slice(1)}/index.html`, renderPage(template, {
      title, description, canonical: url,
      ld: [
        breadcrumbLd(crumbs.map((c) => ({ name: c.name, url: `${SITE}${c.path}` }))),
        { '@context': 'https://schema.org', '@type': 'CollectionPage', name: category.kategori_adi, url, description,
          mainEntity: { '@type': 'ItemList', numberOfItems: list.length,
            itemListElement: list.slice(0, 100).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${paths.product(p)}`, name: displayName(p.urun_adi) })) } },
      ],
      body: `${nav(crumbs)}<h1>${esc(category.kategori_adi)}</h1><p>${esc(category.aciklama?.trim() || description)}</p>${children.length ? `<h2>Alt kategoriler</h2>${categoryLinks(children)}` : ''}<h2>${esc(category.kategori_adi)} ürünleri (${list.length})</h2>${list.length ? productListHtml(list, paths) : '<p>Bu kategoride şu an satışta ürün yok.</p>'}`,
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
    const own = String(p.aciklama || '').replace(/\s+/g, ' ').trim()
    const description = own ? clip(own) : `${name}${brand ? ` (${brand})` : ''} Efsane Baharat'ta. Güvenli ödeme ve hızlı kargo ile sipariş verin.`
    const offers = productOffers(p, url)
    const productLd = { '@context': 'https://schema.org', '@type': 'Product', name, description, url }
    if (image) productLd.image = [image]
    if (brand) productLd.brand = { '@type': 'Brand', name: brand }
    if (category) productLd.category = trail.map((c) => c.kategori_adi).join(' > ')
    if (p.urun_kodu) productLd.sku = String(p.urun_kodu)
    if (offers) productLd.offers = offers
    const variants = (p.urun_stoklari || []).filter((s) => Number(s.fiyat) > 0)
    files.set(`${pathName.slice(1)}/index.html`, renderPage(template, {
      title: `${name} | Efsane Baharat`, description, canonical: url, image, type: 'product',
      ld: [productLd, breadcrumbLd(crumbs.map((c) => ({ name: c.name, url: `${SITE}${c.path}` })))],
      body: `${nav(crumbs)}<h1>${esc(name)}</h1>${image ? `<img src="${esc(image)}" alt="${esc(name)}" width="480" height="480" style="max-width:100%;height:auto" />` : ''}
${brand ? `<p>Marka: ${esc(brand)}</p>` : ''}${category ? `<p>Kategori: <a href="${esc(paths.category(category.id))}">${esc(category.kategori_adi)}</a></p>` : ''}
${variants.length ? `<h2>Seçenekler ve fiyatlar</h2><ul>${variants.map((s) => `<li>${esc(unitLabel(s))}: ${esc(money(s.fiyat))}</li>`).join('')}</ul><p>Fiyatlara KDV dahildir. Bayiler toptan fiyatları giriş yaptıktan sonra görür.</p>` : '<p>Bu ürün şu an satışta değil.</p>'}
${own ? `<h2>Ürün açıklaması</h2><p>${esc(own)}</p>` : ''}`,
    }))
    redirects.push([`/urun/${p.id}`, pathName])
    sitemap.push({ loc: url, priority: '0.6', image })
  }

  // Yasal metinler
  for (const [route, label] of Object.entries(seo.legalPageTitles)) {
    const key = route.slice(1)
    const text = String(legalTexts[key] || '').trim()
    const description = seo.legalDescription(label)
    const paragraphs = text ? text.split(/\n{2,}/).map((t) => `<p>${esc(t.trim()).replace(/\n/g, '<br />')}</p>`).join('') : `<p>${esc(description)}</p>`
    files.set(`${key}/index.html`, renderPage(template, { title: `${label} | Efsane Baharat`, description, canonical: `${SITE}${route}`, body: `<h1>${esc(label)}</h1>${paragraphs}` }))
    sitemap.push({ loc: `${SITE}${route}`, priority: '0.3' })
  }

  // Uygulama kabuğu (gizli sayfalar) ve gerçek 404 sayfası
  files.set('spa.html', template)
  files.set('404.html', renderPage(template, {
    title: 'Sayfa bulunamadı | Efsane Baharat', description: 'Aradığınız sayfa bulunamadı.', canonical: null, robots: 'noindex,follow',
    body: '<h1>Sayfa bulunamadı</h1><p><a href="/">Ana sayfaya dön</a> · <a href="/urunler">Tüm ürünler</a></p>',
  }))

  files.set('sitemap.xml', buildSitemapXml(sitemap, today))
  files.set('llms.txt', buildLlmsTxt({ products, categories, roots, paths, businessInfo, seo }))
  return { files, redirects }
}

export function buildSitemapXml(entries, today) {
  const seen = new Set()
  const body = entries.filter((e) => !seen.has(e.loc) && seen.add(e.loc)).map((e) =>
    `  <url><loc>${esc(e.loc)}</loc><lastmod>${today}</lastmod><priority>${e.priority}</priority>${e.image ? `<image:image><image:loc>${esc(e.image)}</image:loc></image:image>` : ''}</url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`
}

function buildLlmsTxt({ products, categories, roots, paths, businessInfo }) {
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

export function buildRedirectsConf(redirects) {
  return redirects.map(([from, to]) => `location = ${from} { return 301 ${to}$is_args$args; }`).join('\n') + '\n'
}

async function main() {
  const dist = path.join(ROOT, 'dist')
  const template = readFileSync(path.join(dist, 'index.html'), 'utf8')
  const supabaseUrl = process.env.VITE_SUPABASE_URL || ''
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || ''
  let catalog = { products: [], categories: [], brands: [] }
  let legalTexts = {}
  if (supabaseUrl && anonKey) {
    try {
      catalog = await fetchCatalog({ supabaseUrl, anonKey })
    } catch (error) {
      console.warn(`[prerender] Katalog alınamadı, yalnız sabit sayfalar yazılıyor: ${error.message}`)
    }
    legalTexts = await fetchLegal({ supabaseUrl, anonKey })
  } else {
    console.warn('[prerender] Supabase ayarı yok, yalnız sabit sayfalar yazılıyor.')
  }
  const { files, redirects } = buildSite({ template, ...catalog, legalTexts, supabaseUrl })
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
