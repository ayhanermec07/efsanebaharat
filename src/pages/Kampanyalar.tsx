import toast from 'react-hot-toast'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Copy, RotateCcw } from 'lucide-react'
import { Banner, Empty, Motif } from '../components/Motif'
import Shelf, { ShelfSkeleton } from '../components/Shelf'
import { useAuth } from '../contexts/AuthContext'
import { formatPrice } from '../lib/currency'
import { loadPublicCatalog, type CatalogProduct } from '../lib/catalog'
import { setPageIndexable } from '../lib/seo'
import { supabase } from '../lib/supabase'

interface Kampanya {
  id: string
  kod: string
  ad: string
  aciklama: string
  indirim_tipi: 'yuzde' | 'tutar'
  indirim_degeri: number
  baslangic_tarihi: string
  bitis_tarihi: string
  aktif: boolean
  kapsam: 'tum_urunler' | 'kategori' | 'marka' | 'secili_urunler'
  kategori_id?: string
  marka_id?: string
}

interface KampanyaWithProducts extends Kampanya {
  urunler: CatalogProduct[]
  toplam: number
}

export default function Kampanyalar() {
  const { user, musteriData } = useAuth()
  const [kampanyalar, setKampanyalar] = useState<KampanyaWithProducts[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  async function copyCode(kampanya: Kampanya) {
    if (!kampanya.kod) return
    setCopiedId(null)
    try {
      await navigator.clipboard.writeText(kampanya.kod)
      setCopiedId(kampanya.id)
    } catch {
      toast.error('Kod kopyalanamadı. Kodu seçerek kopyalayabilirsiniz.')
    }
  }

  const loadKampanyalarWithProducts = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError(false)

      const now = new Date().toISOString()
      const { data: kampanyalarData, error: kampanyalarError } = await supabase
        .from('kampanyalar')
        .select('*')
        .eq('aktif', true)
        .lte('baslangic_tarihi', now)
        .gte('bitis_tarihi', now)
        .neq('kapsam', 'tum_urunler')
        .order('olusturma_tarihi', { ascending: false })

      if (kampanyalarError) throw kampanyalarError
      if (!kampanyalarData || kampanyalarData.length === 0) {
        setKampanyalar([])
        return
      }

      // Kapsam, satış satırı grubu ve kampanyanın hedef grubu sunucuda uygulanır;
      // her kampanya için tek katalog isteği yapılır.
      const pages = await Promise.all(
        kampanyalarData.map((kampanya) => loadPublicCatalog({ kampanya: kampanya.id, limit: 12 }))
      )
      const kampanyalarWithProducts: KampanyaWithProducts[] = kampanyalarData
        .map((kampanya, index) => ({ ...kampanya, urunler: pages[index].urunler, toplam: pages[index].toplam }))
        .filter((kampanya, index) => !pages[index].kampanyaGecersiz && kampanya.urunler.length > 0)

      setKampanyalar(kampanyalarWithProducts)
    } catch (error) {
      console.error('Kampanyalar yüklenirken hata:', error)
      setKampanyalar([])
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  // Oturum/müşteri tipi değişince bayi fiyatı yeniden yetkilendirilerek alınır.
  const viewerKey = `${user?.id || 'anon'}:${musteriData?.musteri_tipi || ''}`
  useEffect(() => {
    loadKampanyalarWithProducts()
  }, [loadKampanyalarWithProducts, viewerKey])

  const empty = !loading && !loadError && kampanyalar.length === 0
  useEffect(() => { setPageIndexable(!empty) }, [empty])

  function formatDate(dateString: string) {
    return new Date(dateString).toLocaleDateString('tr-TR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  return <section className="wrap catalog blockSpace">
    <Banner title="Kampanyalar" />
    <p className="lead text-center">Aktif indirimler ve kampanyalı ürünler burada listelenir.</p>
    {loading ? <ShelfSkeleton />
      : loadError ? <Empty title="Kampanyalar yüklenemedi"><p>Bağlantıyı kontrol edip tekrar deneyin.</p><button type="button" className="button" onClick={loadKampanyalarWithProducts}><RotateCcw size={18} aria-hidden="true" />Tekrar dene</button></Empty>
      : kampanyalar.length === 0 ? <Empty title="Aktif kampanya yok"><p>Güncel fiyatları ürün kataloğundan, ücretsiz kargo koşullarını teslimat sayfasından görebilirsiniz.</p><div className="flex flex-wrap justify-center gap-3"><Link to="/urunler" className="button">Ürünleri incele</Link><Link to="/teslimat-kargo" className="button ghost">Kargo koşulları</Link></div></Empty>
      : <div className="grid gap-12">{kampanyalar.map(kampanya => <section key={kampanya.id} className="min-w-0">
        <div className={`campaign ${kampanya.kod ? 'coupon-card' : ''}`}>
          <Motif name={kampanya.kod ? 'coupon' : 'spice-lower'} />
          <span className="label">{formatDate(kampanya.baslangic_tarihi)} – {formatDate(kampanya.bitis_tarihi)}</span>
          <h2>{kampanya.ad} <em>{kampanya.indirim_tipi === 'yuzde' ? `%${kampanya.indirim_degeri}` : formatPrice(kampanya.indirim_degeri)} indirim</em></h2>
          {kampanya.aciklama && <p>{kampanya.aciklama}</p>}
          <div className="campaignActions">
            {kampanya.kod && <><strong className="code">{kampanya.kod}</strong>
              <button type="button" onClick={() => copyCode(kampanya)} aria-label={`${kampanya.kod} kampanya kodunu kopyala`} className="copyBtn">
                {copiedId === kampanya.id ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                <span aria-live="polite">{copiedId === kampanya.id ? 'Kopyalandı' : 'Kodu kopyala'}</span>
              </button></>}
            {kampanya.toplam > kampanya.urunler.length && <Link className="button" to={`/urunler?kampanya=${kampanya.id}`}>Tümünü gör ({kampanya.toplam})<ArrowRight size={18} aria-hidden="true" /></Link>}
          </div>
        </div>
        <div className="mt-6"><Shelf products={kampanya.urunler} kampanya={{ indirim_tipi: kampanya.indirim_tipi, indirim_degeri: kampanya.indirim_degeri }} /></div>
      </section>)}</div>}
  </section>
}
