import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, PackageSearch, RotateCcw } from 'lucide-react'
import UrunKart from '../components/UrunKart'
import StaggeredProducts from '../components/StaggeredProducts'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { fetchInBatches } from '../utils/supabaseBatch'
import { attachViewerPrices, loadViewerPrices, PRODUCT_PUBLIC_COLUMNS, STOREFRONT_STOCK_COLUMNS } from '../lib/stock-prices'
import { ArtDecoration } from '../components/ArtDecoration'
import '../components/category-artwork.css'

const RAF_BOYUTU = 20

export default function EnCokSatan() {
  const { musteriData } = useAuth()
  const [urunler, setUrunler] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  const fetchProductDetails = useCallback(async (
    urunIds: string[],
    satisSayilari?: { [key: string]: number }
  ) => {
    const { data: urunlerData, error: urunlerError } = await supabase
      .from('urunler')
      .select(PRODUCT_PUBLIC_COLUMNS)
      .in('id', urunIds)
      .eq('aktif_durum', true)

    if (urunlerError) throw urunlerError
    if (!urunlerData || urunlerData.length === 0) {
      setUrunler([])
      return
    }

    const ids = urunlerData.map(u => u.id)
    const kategoriIds = [...new Set(urunlerData.map(u => u.kategori_id).filter(Boolean))]
    const markaIds = [...new Set(urunlerData.map(u => u.marka_id).filter(Boolean))]

    const [{ data: kategoriler }, { data: markalar }, { data: stokSatirlari }, { data: gorseller }, fiyatlar] = await Promise.all([
      fetchInBatches(kategoriIds, batchIds =>
        supabase.from('kategoriler').select('id, kategori_adi').in('id', batchIds)
      ),
      fetchInBatches(markaIds, batchIds =>
        supabase.from('markalar').select('id, marka_adi').in('id', batchIds)
      ),
      fetchInBatches(ids, batchIds =>
        supabase.from('urun_stoklari').select(STOREFRONT_STOCK_COLUMNS).in('urun_id', batchIds).eq('aktif_durum', true)
      ),
      fetchInBatches(ids, batchIds =>
        supabase.from('urun_gorselleri').select('*').in('urun_id', batchIds).order('sira_no')
      ),
      loadViewerPrices(supabase, ids)
    ])
    const stoklar = attachViewerPrices(stokSatirlari || [], fiyatlar)

    const musteriTipi = musteriData?.musteri_tipi || 'musteri'
    const list = urunlerData.map(urun => {
      const urunStoklari = stoklar.filter(s => s.urun_id === urun.id)
      const filtreliStoklar = urunStoklari.filter(s =>
        !s.stok_grubu || s.stok_grubu === 'hepsi' || s.stok_grubu === musteriTipi
      )

      return {
        ...urun,
        satis_sayisi: satisSayilari?.[urun.id] || 0,
        urun_stoklari: filtreliStoklar,
        urun_gorselleri: gorseller?.filter(g => g.urun_id === urun.id) || [],
        kategoriler: kategoriler?.find(k => k.id === urun.kategori_id),
        markalar: markalar?.find(m => m.id === urun.marka_id)
      }
    })

    // Gelen kimlik sırası korunur; satılabilir seçeneği olmayan ürün rafa konmaz.
    const sira = new Map(urunIds.map((id, index) => [id, index]))
    list.sort((a, b) => (sira.get(a.id) ?? 0) - (sira.get(b.id) ?? 0))
    setUrunler(list.filter(urun => urun.urun_stoklari.some((s: any) => Number(s.fiyat) > 0)).slice(0, RAF_BOYUTU))
  }, [musteriData?.musteri_tipi])

  const loadProducts = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError(false)

      // Sıra: satış verisi → panelden seçilen ürünler → görselli aktif ürünler.
      // Satış verisi azken raf boş/tek ürünlü görünmesin diye liste doldurulur.
      const { data: satislar, error: satisError } = await supabase
        .rpc('popular_product_summary', { p_limit: RAF_BOYUTU })
      if (satisError) throw satisError

      const satisSayilari: { [key: string]: number } = {}
      satislar?.forEach((satis: any) => { satisSayilari[satis.urun_id] = Number(satis.satis_sayisi || 0) })
      const ids: string[] = (satislar || []).map((satis: any) => satis.urun_id)

      if (ids.length < RAF_BOYUTU) {
        const { data: onerilen } = await supabase
          .from('onerilen_urunler')
          .select('urun_id, goruntuleme_sirasi')
          .eq('manuel_secim', true)
          .order('goruntuleme_sirasi', { ascending: true })
        for (const row of onerilen || []) if (!ids.includes(row.urun_id)) ids.push(row.urun_id)
      }
      if (ids.length < RAF_BOYUTU) {
        const { data: aktifUrunler } = await supabase
          .from('urunler')
          .select('id')
          .eq('aktif_durum', true)
          .not('ana_gorsel_url', 'is', null)
          .order('updated_at', { ascending: false })
          .limit(RAF_BOYUTU * 2)
        for (const row of aktifUrunler || []) if (ids.length < RAF_BOYUTU * 2 && !ids.includes(row.id)) ids.push(row.id)
      }

      if (ids.length > 0) await fetchProductDetails(ids, satisSayilari)
      else setUrunler([])
    } catch (error) {
      console.error('Ürünler yüklenirken hata:', error)
      setUrunler([])
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [fetchProductDetails])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  return (
    <div className="min-w-0">
      <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="bestseller-art-heading mb-6">
        <ArtDecoration kind="bestseller-left" className="bestseller-heading-art" />
        <div className="min-w-0 text-center">
          <h1 className="break-words text-2xl font-semibold sm:text-3xl">En çok satanlar</h1>
          <p className="mt-2 text-xs leading-5 text-brand-muted sm:text-sm">
            Müşterilerimizin en çok tercih ettiği ve öne çıkardığımız ürünler.
          </p>
        </div>
        <ArtDecoration kind="bestseller-right" className="bestseller-heading-art" />
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
            <div key={item} className="h-72 animate-pulse rounded-lg bg-white shadow-sm" />
          ))}
        </div>
      ) : loadError ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-red-200 bg-white p-6 text-center">
          <AlertCircle className="h-12 w-12 text-brand-secondary" />
          <h2 className="mt-3 text-xl font-bold text-zinc-950">Ürünler yüklenemedi</h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-zinc-500">Bağlantıyı kontrol edip tekrar deneyin.</p>
          <button type="button" onClick={loadProducts} className="mt-5 flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 text-white"><RotateCcw className="h-4 w-4" />Tekrar dene</button>
        </div>
      ) : urunler.length === 0 ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-white p-6 text-center">
          <PackageSearch className="h-12 w-12 text-brand-muted" />
          <h2 className="mt-3 text-xl font-bold text-zinc-950">Henüz ürün yok</h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-zinc-500">Bu raf için gösterilecek ürün bulunamadı.</p>
        </div>
      ) : (
        <StaggeredProducts className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {urunler.map((urun) => (
            <UrunKart key={urun.id} urun={urun} />
          ))}
        </StaggeredProducts>
      )}
      </div>
    </div>
  )
}
