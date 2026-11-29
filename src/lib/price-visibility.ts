// Fiyat görünürlüğü tek yerden yönetilir.
//
// Perakende fiyat (toptan × commerce_configuration.retail_markup, üst adıma
// yuvarlanmış) sunucuda hesaplanır; ziyaretçi ve müşteri perakende, bayi ve XML
// müşterisi toptan fiyat görür. Ham toptan fiyat anonim ziyaretçiye verilmez.
// false yapılırsa fiyatlar yeniden yalnız bayi/XML müşterisi/yöneticiye görünür.
export const PUBLIC_PRICES_ENABLED = true

const PRICE_VIEWER_TYPES = new Set(['bayi', 'xml_musteri', 'admin'])

export function canSeePrices(options: { isAdmin?: boolean; musteriTipi?: string | null; publicPrices?: boolean }) {
  if (options.publicPrices ?? PUBLIC_PRICES_ENABLED) return true
  if (options.isAdmin) return true
  return PRICE_VIEWER_TYPES.has(String(options.musteriTipi || ''))
}
