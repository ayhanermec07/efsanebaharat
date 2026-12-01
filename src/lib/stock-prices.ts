import type { SupabaseClient } from '@supabase/supabase-js'

// Ham toptan fiyat (urun_stoklari.fiyat) anonim ziyaretçiye açık değildir.
// Mağaza stok satırlarını bu kolonlarla okur, fiyatı ise izleyiciye göre
// sunucuda hesaplanan viewer_stock_prices RPC'sinden alır:
// perakende müşteri/ziyaretçi perakende, bayi/XML müşterisi toptan fiyat görür.
export const STOREFRONT_STOCK_COLUMNS =
  'id, urun_id, birim_turu, birim_adedi, birim_adedi_turu, min_siparis_miktari, stok_birimi, stok_grubu, aktif_durum'

// urunler.fiyat da XML toptan fiyatıdır; ziyaretçi ve üye rolleri bu kolonu okuyamaz.
export const PRODUCT_PUBLIC_COLUMNS =
  'id, urun_adi, urun_kodu, aciklama, kategori_id, marka_id, ana_gorsel_url, urun_gorselleri, aktif, aktif_durum, min_siparis_miktari, created_at, updated_at, xml_product_id, barcode, xml_currency, xml_tax_rate, xml_desi, xml_source_url, xml_last_imported_at'

// Yönetim ekranları stok satırını fiyatsız okur; ham fiyat yalnız admin_stock_prices'tan gelir.
export const ADMIN_STOCK_COLUMNS =
  'id, urun_id, birim_turu, birim_adedi, birim_adedi_turu, stok_miktari, stok_birimi, stok_grubu, min_siparis_miktari, aktif, aktif_durum, xml_export, created_at, updated_at, xml_imported, kaynak_stok_id'

export type AdminStockPrice = { fiyat: number; perakende_fiyat: number | null; otomatik_perakende: number | null; uygulanan_marj: number | null; marj_kaynagi: string | null }

export async function loadAdminStockPrices(client: SupabaseClient, productIds: string[] | null) {
  const prices = new Map<string, AdminStockPrice>()
  const batches = productIds === null ? [null] : Array.from({ length: Math.ceil(productIds.length / 200) }, (_, i) => productIds.slice(i * 200, i * 200 + 200))
  for (const batch of batches) {
    const { data, error } = await client.rpc('admin_stock_prices', { p_urun_ids: batch })
    if (error) throw error
    for (const row of (data || []) as Array<{ id: string; fiyat: number | string; perakende_fiyat: number | string | null; otomatik_perakende: number | string | null; uygulanan_marj?: number | string | null; marj_kaynagi?: string | null }>) {
      prices.set(row.id, {
        fiyat: Number(row.fiyat),
        perakende_fiyat: row.perakende_fiyat === null ? null : Number(row.perakende_fiyat),
        otomatik_perakende: row.otomatik_perakende === null ? null : Number(row.otomatik_perakende),
        uygulanan_marj: row.uygulanan_marj === null || row.uygulanan_marj === undefined ? null : Number(row.uygulanan_marj),
        marj_kaynagi: row.marj_kaynagi ?? null,
      })
    }
  }
  return prices
}

export function attachAdminPrices<T extends { id: string }>(stocks: T[], prices: Map<string, AdminStockPrice>) {
  return stocks.map((stock) => ({ ...stock, fiyat: 0, perakende_fiyat: null, otomatik_perakende: null, uygulanan_marj: null, marj_kaynagi: null, ...prices.get(stock.id) }))
}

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
