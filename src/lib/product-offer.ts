type Package = {
  fiyat: number | string
  birim_turu: string
  birim_adedi?: number | null
  birim_adedi_turu?: string | null
  min_siparis_miktari?: number | null
}

export type StockAvailability = {
  stok_id: string
  stok_birimi: string
  musait_miktar: number
}

function unitFactor(unit: string) {
  switch (unit.toLowerCase()) {
    case 'gr':
    case 'gram': return 1
    case 'kg':
    case 'kilogram': return 1000
    default: return null
  }
}

export function offerAvailability(stock: Package, available?: StockAvailability | null) {
  if (!available || !Number.isFinite(available.musait_miktar)) return undefined
  const packageUnit = stock.birim_adedi_turu || stock.birim_turu
  const stockUnit = available.stok_birimi
  const amount = Number(stock.birim_adedi ?? 1) * Number(stock.min_siparis_miktari ?? 1)
  if (!Number.isFinite(amount) || amount <= 0) return undefined
  const packageFactor = unitFactor(packageUnit)
  const stockFactor = unitFactor(stockUnit)
  if (packageUnit === 'adet' && stockUnit === 'adet') return available.musait_miktar >= amount
  if (packageFactor === null || stockFactor === null) return undefined
  return available.musait_miktar * stockFactor >= amount * packageFactor
}

// Satılabilir paket sayısı; birimler karşılaştırılamıyorsa undefined döner.
export function packagesLeft(stock: Package, available?: StockAvailability | null) {
  if (!available || !Number.isFinite(available.musait_miktar)) return undefined
  const packageUnit = stock.birim_adedi_turu || stock.birim_turu
  const amount = Number(stock.birim_adedi ?? 1)
  if (!Number.isFinite(amount) || amount <= 0) return undefined
  if (packageUnit === 'adet' && available.stok_birimi === 'adet') return Math.floor(available.musait_miktar / amount)
  const packageFactor = unitFactor(packageUnit)
  const stockFactor = unitFactor(available.stok_birimi)
  if (packageFactor === null || stockFactor === null) return undefined
  return Math.floor(available.musait_miktar * stockFactor / (amount * packageFactor))
}

export function publicProductOffer(price: number, url: string, inStock?: boolean) {
  if (!Number.isFinite(price) || price <= 0) return undefined
  return {
    '@type': 'Offer',
    url,
    priceCurrency: 'TRY',
    price: price.toFixed(2),
    ...(inStock === undefined ? {} : { availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' }),
    itemCondition: 'https://schema.org/NewCondition',
  }
}

export function publicProductDescription(value?: string | null, brand?: string | null) {
  const text = value?.trim() || ''
  if (!brand) return text
  const normalize = (value: string) => value.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]/gu, '')
  // Ürün kaydıyla çelişen açık marka cümlesi doğrulanana kadar gösterilmez.
  return text.replace(/(^|[.!?]\s+|\n+)Marka:\s*([^.!?\n]+)[.]?/giu, (sentence, prefix: string, claimed: string) =>
    normalize(claimed) === normalize(brand) ? sentence : prefix
  ).replace(/ {2,}/g, ' ').trim()
}

export function productSnippet(name: string, value?: string | null, brand?: string | null) {
  const own = publicProductDescription(value, brand).replace(/\s+/g, ' ')
  const description = own ? `${name} — ${own}` : `${name} Efsane Baharat’ta. Ürün ve paket bilgilerini inceleyin.`
  return description.length > 160 ? `${description.slice(0, 157).trimEnd()}...` : description
}
