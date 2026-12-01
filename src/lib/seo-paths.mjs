// Okunabilir ürün ve kategori adresleri. Hem uygulama (Vite) hem derleme sonrası
// ön-üretim betiği (scripts/prerender.mjs) bu tek kaynağı kullanır.
// Ürün: /urun/<ad-slug>-<uuid> (uuid adresin sonunda olduğu için ad değişse de bulunur).
// Kategori: /kategori/<ad-slug> (aynı adlı kategoride üst kategori adı eklenir).

const TR_MAP = { ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', I: 'i', İ: 'i', ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u', â: 'a', Â: 'a', î: 'i', Î: 'i', û: 'u', Û: 'u' }
const UUID_AT_END = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

export function slugify(text, max = 80) {
  const ascii = String(text ?? '')
    .replace(/[çÇğĞıIİöÖşŞüÜâÂîÎûÛ]/g, (ch) => TR_MAP[ch] || ch)
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' ve ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (ascii.length <= max) return ascii
  const cut = ascii.slice(0, max)
  const lastDash = cut.lastIndexOf('-')
  return (lastDash > 20 ? cut.slice(0, lastDash) : cut).replace(/-+$/g, '')
}

export function productPath(product) {
  const id = String(product?.id ?? '')
  const slug = slugify(product?.urun_adi ?? product?.name ?? '')
  return slug ? `/urun/${slug}-${id}` : `/urun/${id}`
}

export function productIdFromParam(param) {
  const match = String(param ?? '').match(UUID_AT_END)
  return match ? match[1].toLowerCase() : null
}

// id -> /kategori/<slug>. Aynı slug'lı kategorilere üst kategori adı, yine çakışırsa kısa kimlik eklenir.
export function categoryPathMap(categories) {
  const list = Array.isArray(categories) ? categories : []
  const byId = new Map(list.map((c) => [String(c.id), c]))
  const base = new Map(list.map((c) => [String(c.id), slugify(c.kategori_adi) || String(c.id).slice(0, 8)]))
  const counts = new Map()
  for (const slug of base.values()) counts.set(slug, (counts.get(slug) || 0) + 1)
  const used = new Set()
  const result = new Map()
  const ordered = [...list].sort((a, b) => String(a.id).localeCompare(String(b.id)))
  for (const c of ordered) {
    const id = String(c.id)
    let slug = base.get(id)
    if (counts.get(slug) > 1) {
      const parent = c.ust_kategori_id ? byId.get(String(c.ust_kategori_id)) : null
      if (parent) slug = `${slugify(parent.kategori_adi)}-${slug}`
    }
    if (used.has(slug)) slug = `${slug}-${id.slice(0, 6)}`
    used.add(slug)
    result.set(id, `/kategori/${slug}`)
  }
  return result
}

export function categoryIdFromSlug(categories, slug) {
  const target = `/kategori/${String(slug ?? '').toLowerCase()}`
  for (const [id, path] of categoryPathMap(categories)) if (path === target) return id
  return null
}

const UNITS = new Set(['ml', 'gr', 'g', 'kg', 'lt', 'l', 'cc', 'mg', 'cl'])
const SMALL = new Set(['ve', 'ile', 'veya', 'de', 'da'])

// Muhasebeden tamamı büyük harf gelen ürün adlarını başlık ve açıklamalar için okunur yazar:
// "CEMİL EFENDİ KEKİK SUYU 1 LT" -> "Cemil Efendi Kekik Suyu 1 lt". Karışık yazılmış adlara dokunmaz.
export function displayName(name) {
  const text = String(name ?? '').replace(/\s+/g, ' ').trim()
  const letters = text.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '')
  if (!letters || letters !== letters.toLocaleUpperCase('tr-TR')) return text
  return text.toLocaleLowerCase('tr-TR').split(' ').map((word, index) => {
    if (UNITS.has(word) || (index > 0 && SMALL.has(word))) return word
    if (/^\d/.test(word)) return word
    return word.replace(/^([("']?)(\p{L})/u, (_m, pre, ch) => pre + ch.toLocaleUpperCase('tr-TR'))
  }).join(' ')
}
