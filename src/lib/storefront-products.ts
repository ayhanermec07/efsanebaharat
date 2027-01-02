import { fetchInBatches } from '../utils/supabaseBatch'
import { attachViewerPrices, loadViewerPrices, PRODUCT_PUBLIC_COLUMNS, STOREFRONT_STOCK_COLUMNS } from './stock-prices'
import { supabase } from './supabase'
import { preferXmlStocks } from './xml-order'

// Kimlikleri verilen ürünleri kart biçiminde, verilen sırayla yükler. Fiyat izleyiciye göre sunucuda hesaplanır.
export async function loadProductsByIds(ids: string[], customerType?: string | null): Promise<any[]> {
  if (!ids.length) return []
  const { data: products, error } = await fetchInBatches(ids, batch =>
    supabase.from('urunler').select(PRODUCT_PUBLIC_COLUMNS).in('id', batch).eq('aktif_durum', true))
  if (error) throw error
  if (!products?.length) return []

  const found = products.map((product: any) => product.id)
  const unique = (key: string) => [...new Set(products.map((product: any) => product[key]).filter(Boolean))] as string[]
  const [categories, brands, stockRows, images, prices] = await Promise.all([
    fetchInBatches(unique('kategori_id'), batch => supabase.from('kategoriler').select('id, kategori_adi').in('id', batch)),
    fetchInBatches(unique('marka_id'), batch => supabase.from('markalar').select('id, marka_adi').in('id', batch)),
    fetchInBatches(found, batch => supabase.from('urun_stoklari').select(STOREFRONT_STOCK_COLUMNS).in('urun_id', batch).eq('aktif_durum', true)),
    fetchInBatches(found, batch => supabase.from('urun_gorselleri').select('*').in('urun_id', batch).order('sira_no')),
    loadViewerPrices(supabase, found),
  ])
  if (stockRows.error) throw stockRows.error
  const group = customerType || 'musteri'
  const stocks = attachViewerPrices((stockRows.data || []) as any[], prices)
    .filter((stock: any) => !stock.stok_grubu || stock.stok_grubu === 'hepsi' || stock.stok_grubu === group)
  const order = new Map(ids.map((id, index) => [id, index]))
  return products.map((product: any) => {
    const rows = stocks.filter((stock: any) => stock.urun_id === product.id)
    return {
      ...product,
      urun_stoklari: group === 'xml_musteri' ? preferXmlStocks(rows as any) : rows,
      urun_gorselleri: (images.data || []).filter((image: any) => image.urun_id === product.id),
      kategoriler: categories.data?.find((category: any) => category.id === product.kategori_id),
      markalar: brands.data?.find((brand: any) => brand.id === product.marka_id),
    }
  }).sort((a: any, b: any) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
}

/** Ana sayfa raflarındaki ürün sayısı. */
export const HOME_SHELF = 4

/** Yönetim → Önerilen Ürünler ekranında seçilen ürünler, panel sırasıyla. */
async function loadPickedIds(): Promise<string[]> {
  const { data, error } = await supabase.from('onerilen_urunler').select('urun_id, goruntuleme_sirasi')
    .eq('manuel_secim', true).order('goruntuleme_sirasi', { ascending: true })
  if (error) throw error
  return (data || []).map(row => row.urun_id as string)
}

// Satılabilir seçeneği olmayan ürün rafa konmaz.
const sellable = (products: any[]) => products.filter(product => product.urun_stoklari.some((stock: any) => Number(stock.fiyat) > 0))

/** "Öne çıkanlar" rafının panelden seçilen ürünleri. */
export async function loadRecommended(limit: number, customerType?: string | null): Promise<any[]> {
  return sellable(await loadProductsByIds(await loadPickedIds(), customerType)).slice(0, limit)
}

// Sıra: satış verisi → panelden seçilen ürünler → görselli aktif ürünler.
// Satış verisi azken raf boş/tek ürünlü görünmesin diye liste doldurulur.
export async function loadBestsellers(limit: number, customerType?: string | null): Promise<any[]> {
  const { data: sales, error } = await supabase.rpc('popular_product_summary', { p_limit: limit })
  if (error) throw error
  const ids: string[] = (sales || []).map((row: any) => row.urun_id)
  if (ids.length < limit) {
    for (const id of await loadPickedIds().catch(() => [])) if (!ids.includes(id)) ids.push(id)
  }
  if (ids.length < limit) {
    const { data } = await supabase.from('urunler').select('id').eq('aktif_durum', true)
      .not('ana_gorsel_url', 'is', null).order('updated_at', { ascending: false }).limit(limit * 2)
    for (const row of data || []) if (ids.length < limit * 2 && !ids.includes(row.id)) ids.push(row.id)
  }
  return sellable(await loadProductsByIds(ids, customerType)).slice(0, limit)
}
