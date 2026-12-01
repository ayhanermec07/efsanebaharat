// Perakende marjı yardımcıları. Marj toptan fiyatın katıdır (1,7 = toptan × 1,7).
export const ROUND_STEPS = [1, 5, 10, 100] as const
export const MARKUP_MIN = 1
export const MARKUP_MAX = 10

export type MarkupSource = 'urun' | 'marka' | 'kategori' | 'genel'

export const MARKUP_SOURCE_LABEL: Record<MarkupSource, string> = {
  urun: 'Ürüne özel',
  marka: 'Marka',
  kategori: 'Kategori',
  genel: 'Genel',
}

// "1,7", "1.7" ve " 2 " kabul edilir; aralık dışı veya 3'ten fazla ondalık null döner.
export function parseMarkup(input: string): number | null {
  const text = input.trim().replace(',', '.')
  if (!/^\d{1,2}(\.\d{1,3})?$/.test(text)) return null
  const value = Number(text)
  return value >= MARKUP_MIN && value <= MARKUP_MAX ? value : null
}

export function formatMarkup(value: number | string | null | undefined) {
  const number = Number(value)
  if (value === null || value === undefined || !Number.isFinite(number)) return '—'
  return number.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 3 })
}

export function markupSourceLabel(source: string | null | undefined) {
  return source && source in MARKUP_SOURCE_LABEL ? MARKUP_SOURCE_LABEL[source as MarkupSource] : '—'
}

// Marj yüzdesi örneği: 1,7 → %70 kâr payı.
export function markupPercent(value: number) {
  return Math.round((value - 1) * 1000) / 10
}
