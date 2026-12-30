// İkinci XML listesinin yüzdesi. Boş alan listeyi kapatır (null).
export function parseSecondListPercent(input: string): { value?: number | null; error?: string } {
  const text = input.trim().replace(',', '.')
  if (!text) return { value: null }
  const value = Number(text)
  if (!/^\d+(\.\d{1,2})?$/.test(text) || value <= 0 || value > 500) {
    return { error: 'Yüzde 0’dan büyük, en fazla 500 olmalı (ör. 10 veya 12,5).' }
  }
  return { value }
}
