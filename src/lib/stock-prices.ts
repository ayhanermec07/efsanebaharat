import type { SupabaseClient } from '@supabase/supabase-js'

// Ham toptan fiyat (urun_stoklari.fiyat) anonim ziyaretçiye açık değildir.
// Mağaza stok satırlarını bu kolonlarla okur, fiyatı ise izleyiciye göre
// sunucuda hesaplanan viewer_stock_prices RPC'sinden alır:
// perakende müşteri/ziyaretçi perakende, bayi/XML müşterisi toptan fiyat görür.
export const STOREFRONT_STOCK_COLUMNS =
  'id, urun_id, birim_turu, birim_adedi, birim_adedi_turu, min_siparis_miktari, stok_birimi, stok_grubu, aktif_durum'

type StockRow = { id: string; urun_id: string }
type ViewerPrice = { id: string; urun_id: string; fiyat: number | string }

export function attachViewerPrices<T extends StockRow>(stocks: T[], prices: ViewerPrice[]) {
  const priceById = new Map(prices.map((row) => [row.id, Number(row.fiyat)]))
  return stocks.flatMap((stock) => {
    const fiyat = priceById.get(stock.id)
    return fiyat !== undefined && Number.isFinite(fiyat) && fiyat > 0 ? [{ ...stock, fiyat }] : []
  })
}

export async function loadViewerPrices(client: SupabaseClient, productIds: string[]) {
  const prices: ViewerPrice[] = []
  for (let index = 0; index < productIds.length; index += 200) {
    const { data, error } = await client.rpc('viewer_stock_prices', { p_urun_ids: productIds.slice(index, index + 200) })
    if (error) throw error
    prices.push(...((data || []) as ViewerPrice[]))
  }
  return prices
}
