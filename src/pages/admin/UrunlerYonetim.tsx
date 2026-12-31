import { useCallback, useEffect, useRef, useState } from 'react'
import { publicSupabase, supabase } from '../../lib/supabase'
import { Plus, Edit, Trash2, Save, ExternalLink, Link2, Lock, FileCode, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { ImageUpload } from '../../components/ImageUpload'
import AccessibleModal from '../../components/admin/AccessibleModal'
import { deactivateProduct } from '../../lib/admin-product-deactivation'
import { MANAGEMENT_PAGE_SIZE, managementPageRange, managementSearchPattern } from '../../lib/admin-management-query'
import { formatPrice } from '../../lib/currency'
import { loadAdminStockPrices, PRODUCT_PUBLIC_COLUMNS } from '../../lib/stock-prices'
import PerakendeMarjPaneli from '../../components/admin/PerakendeMarjPaneli'
import { formatMarkup, markupSourceLabel } from '../../lib/retail-markup'
import { productPath } from '../../lib/seo-paths.mjs'
import { SiteImage } from '../../components/SiteImage'

// Formdaki stok satırı. `id` yalnızca veritabanında var olan satırlarda bulunur;
// kayıt komutu bu kimliği koruyarak günceller, yeni satırlar yeni UUID alır.
type StokSatiri = {
  id?: string
  birim_adedi: number
  birim_adedi_turu?: string
  birim_turu: string
  fiyat: number
  stok_miktari: number
  stok_birimi: string
  min_siparis_miktari: number
  stok_grubu: string
  xml_export: boolean
  aktif_durum: boolean
  xml_imported?: boolean
  kaynak_stok_id?: string | null
  // Elle perakende fiyat (boş = toptan × çarpan, otomatik). Ayrı yönetici RPC'siyle kaydedilir.
  perakende_fiyat?: number | null
  perakende_ilk?: number | null
  otomatik_perakende?: number | null
  uygulanan_marj?: number | null
}

function yeniStokSatiri(): StokSatiri {
  return { birim_adedi: 100, birim_adedi_turu: 'gr', birim_turu: 'gr', fiyat: 0, stok_miktari: 0, stok_birimi: 'gr', min_siparis_miktari: 1, stok_grubu: 'hepsi', xml_export: false, aktif_durum: true }
}

function kisaBirim(birim: unknown) {
  if (birim === 'gram') return 'gr'
  if (birim === 'kilogram') return 'kg'
  return typeof birim === 'string' && birim ? birim : 'gr'
}

// Edge Function hata gövdesindeki Türkçe açıklamayı okur.
async function fonksiyonHataMesaji(error: unknown, data: unknown) {
  const body = data as { error?: { message?: string } } | null
  if (body?.error?.message) return body.error.message
  const context = (error as { context?: unknown } | null)?.context
  if (context instanceof Response) {
    const parsed = await context.clone().json().catch(() => null)
    if (parsed?.error?.message) return String(parsed.error.message)
  }
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

export default function UrunlerYonetim() {
  const [urunler, setUrunler] = useState<any[]>([])
  const [kategoriler, setKategoriler] = useState<any[]>([])
  const [markalar, setMarkalar] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    urun_adi: '',
    aciklama: '',
    kategori_id: '',
    marka_id: '',
    aktif_durum: true
  })
  const [stoklar, setStoklar] = useState<StokSatiri[]>([yeniStokSatiri()])
  const [urunGorselleri, setUrunGorselleri] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [formYukleniyor, setFormYukleniyor] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [loadError, setLoadError] = useState(false)
  // Perakende marjı: listede seçilen ürünler ve her ürünün uygulanan marjı.
  const [seciliUrunler, setSeciliUrunler] = useState<Set<string>>(() => new Set())
  const [urunMarjlari, setUrunMarjlari] = useState<Map<string, { marj: number; kaynak: string }>>(() => new Map())
  // Listedeki her ürünün aktif stok satırlarından kaçı bayi XML'ine gönderiliyor.
  const [urunXmlDurumu, setUrunXmlDurumu] = useState<Map<string, { xml: number; toplam: number }>>(() => new Map())
  const [xmlTopluKaydediliyor, setXmlTopluKaydediliyor] = useState(false)
  const listRequest = useRef(0)
  // Hızlı art arda açılan düzenlemelerde eski ürünün yanıtı forma yazılmasın.
  const duzenlemeIstegi = useRef(0)

  const loadData = useCallback(async () => {
    const currentRequest = ++listRequest.current
    setLoading(true)
    setLoadError(false)
    try {
      const range = managementPageRange(page)
      const pattern = managementSearchPattern(search)
      let productQuery = supabase.from('urunler').select(PRODUCT_PUBLIC_COLUMNS, { count: 'exact' })
      if (pattern) productQuery = productQuery.ilike('urun_adi', pattern)
      // Manual fetching (no foreign keys - Supabase best practice)
      const [urunRes, katRes, markaRes] = await Promise.all([
        // Admin listesi oturumlu istemciyle okunur; pasif ürünler de görünür.
        productQuery.order('created_at', { ascending: false }).order('id', { ascending: false }).range(range.from, range.to),
        publicSupabase.from('kategoriler').select('*').eq('aktif_durum', true),
        publicSupabase.from('markalar').select('*').eq('aktif_durum', true)
      ])

      if (urunRes.error) throw urunRes.error
      if (katRes.error) throw katRes.error
      if (markaRes.error) throw markaRes.error
      if (currentRequest !== listRequest.current) return
      setTotalCount(urunRes.count || 0)
      if (page > 1 && urunRes.count !== null && range.from >= urunRes.count) {
        setPage(Math.max(1, Math.ceil(urunRes.count / MANAGEMENT_PAGE_SIZE)))
        return
      }

      if (urunRes.data && katRes.data && markaRes.data) {
        // Manual join - Map kategoriler ve markalar
        const urunlerWithRelations = urunRes.data.map(urun => ({
          ...urun,
          kategoriler: katRes.data.find(k => k.id === urun.kategori_id),
          markalar: markaRes.data.find(m => m.id === urun.marka_id)
        }))
        setUrunler(urunlerWithRelations)
        void loadMarjlar(urunRes.data.map(urun => urun.id), currentRequest)
        void loadXmlDurumu(urunRes.data.map(urun => urun.id), currentRequest)
      }

      if (katRes.data) setKategoriler(katRes.data)
      if (markaRes.data) setMarkalar(markaRes.data)
    } catch (error: any) {
      if (currentRequest !== listRequest.current) return
      console.error('Ürün yükleme hatası:', error)
      setLoadError(true)
      setUrunler([])
    } finally {
      if (currentRequest === listRequest.current) setLoading(false)
    }
  }, [page, search])

  async function loadMarjlar(ids: string[], request: number) {
    if (ids.length === 0) { setUrunMarjlari(new Map()); return }
    const { data, error } = await supabase.rpc('admin_product_markups', { p_urun_ids: ids })
    if (request !== listRequest.current) return
    if (error) { console.error('Marj okuma hatası:', error); return }
    setUrunMarjlari(new Map(((data || []) as Array<{ urun_id: string; uygulanan_marj: number | string; marj_kaynagi: string }>)
      .map(row => [row.urun_id, { marj: Number(row.uygulanan_marj), kaynak: row.marj_kaynagi }])))
  }

  async function loadXmlDurumu(ids: string[], request: number) {
    if (ids.length === 0) { setUrunXmlDurumu(new Map()); return }
    const { data, error } = await supabase.from('urun_stoklari').select('urun_id, xml_export').in('urun_id', ids).eq('aktif_durum', true)
    if (request !== listRequest.current) return
    if (error) { console.error('XML durumu okuma hatası:', error); return }
    const durum = new Map<string, { xml: number; toplam: number }>()
    for (const row of (data || []) as Array<{ urun_id: string; xml_export: boolean | null }>) {
      const onceki = durum.get(row.urun_id) || { xml: 0, toplam: 0 }
      durum.set(row.urun_id, { xml: onceki.xml + (row.xml_export ? 1 : 0), toplam: onceki.toplam + 1 })
    }
    setUrunXmlDurumu(durum)
  }

  // Seçili ürünlerin bütün aktif stok seçenekleri bayi XML'ine eklenir ya da çıkarılır.
  // Yetki RLS'tedir: urun_stoklari'ni yalnız yönetici güncelleyebilir.
  async function xmlTopluAyarla(gonder: boolean) {
    const ids = [...seciliUrunler]
    if (ids.length === 0 || xmlTopluKaydediliyor) return
    if (!gonder && !confirm(`${ids.length} ürün bayi XML'inden çıkarılsın mı?`)) return
    setXmlTopluKaydediliyor(true)
    try {
      let degisen = 0
      let toplam = 0
      // URL uzunluğu sınırına takılmamak için parça parça gönderilir.
      for (let i = 0; i < ids.length; i += 100) {
        const parca = ids.slice(i, i + 100)
        const sayim = await supabase.from('urun_stoklari')
          .select('id', { count: 'exact', head: true })
          .in('urun_id', parca)
          .eq('aktif_durum', true)
        if (sayim.error) throw sayim.error
        toplam += sayim.count || 0
        // Yalnız durumu gerçekten değişecek satırlar güncellenir; böylece kaçının
        // yeni eklendiği/çıkarıldığı ve kaçının zaten o durumda olduğu ayrılır.
        let sorgu = supabase.from('urun_stoklari')
          .update({ xml_export: gonder })
          .in('urun_id', parca)
          .eq('aktif_durum', true)
        sorgu = gonder ? sorgu.or('xml_export.is.null,xml_export.eq.false') : sorgu.eq('xml_export', true)
        const { data, error } = await sorgu.select('id')
        if (error) throw error
        degisen += data?.length || 0
      }
      const ayni = Math.max(0, toplam - degisen)
      if (toplam === 0) {
        toast(`Seçili ${ids.length} üründe aktif stok seçeneği yok; XML'de değişiklik yapılmadı`)
      } else if (degisen === 0) {
        toast(gonder
          ? `Değişiklik yok: ${toplam} stok seçeneğinin hepsi zaten XML'deydi`
          : `Değişiklik yok: ${toplam} stok seçeneğinin hiçbiri XML'de değildi`)
      } else {
        toast.success(gonder
          ? `${degisen} stok seçeneği XML'e eklendi${ayni ? `, ${ayni} tanesi zaten XML'deydi` : ''} (${ids.length} ürün)`
          : `${degisen} stok seçeneği XML'den çıkarıldı${ayni ? `, ${ayni} tanesi zaten XML'de değildi` : ''} (${ids.length} ürün)`,
        { duration: 6000 })
      }
      setSeciliUrunler(new Set())
      await loadData()
    } catch (error: unknown) {
      toast.error('XML ayarı kaydedilemedi: ' + (error instanceof Error ? error.message : 'Bilinmeyen hata'))
    } finally {
      setXmlTopluKaydediliyor(false)
    }
  }

  function secimDegistir(id: string, secili: boolean) {
    setSeciliUrunler(prev => {
      const next = new Set(prev)
      if (secili) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const sayfadakilerSecili = urunler.length > 0 && urunler.every(urun => seciliUrunler.has(urun.id))

  useEffect(() => {
    void loadData()
  }, [loadData])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (saving || formYukleniyor) return

    setSaving(true)
    try {
      // Ürün, stok diff'i ve görseller tek sunucu komutunda, tek transaction içinde
      // kaydedilir. Fiyat/stok/XML otoritesi sunucuda yeniden doğrulanır.
      const { data, error } = await supabase.functions.invoke('admin-product-save', {
        body: {
          urunId: editingId,
          urun: formData,
          stoklar: stoklar.map(s => ({
            id: s.id ?? null,
            birim_turu: s.birim_turu,
            birim_adedi: Number(s.birim_adedi),
            stok_birimi: s.stok_birimi || s.birim_turu,
            fiyat: Number(s.fiyat),
            stok_miktari: Number(s.stok_miktari),
            min_siparis_miktari: Number(s.min_siparis_miktari),
            stok_grubu: s.stok_grubu || 'hepsi',
            xml_export: Boolean(s.xml_export),
            aktif_durum: s.aktif_durum !== false
          })),
          gorseller: urunGorselleri
        }
      })
      if (error || data?.error) throw new Error(await fonksiyonHataMesaji(error, data))

      // Elle perakende fiyatlar ürün kaydından sonra yalnız değişen mevcut satırlar için yazılır.
      const perakendeDegisen = stoklar
        .filter(s => s.id && (s.perakende_fiyat ?? null) !== (s.perakende_ilk ?? null))
        .map(s => ({ id: s.id, perakende_fiyat: s.perakende_fiyat ?? '' }))
      if (perakendeDegisen.length > 0) {
        const { error: perakendeHata } = await supabase.rpc('admin_set_retail_prices', { p_items: perakendeDegisen })
        if (perakendeHata) toast.error('Ürün kaydedildi ancak perakende fiyat kaydedilemedi: ' + perakendeHata.message)
      }

      const ozet = data?.result as { deactivated?: number } | undefined
      const guncelleme = Boolean(editingId)
      resetForm()
      await loadData()
      toast.success(guncelleme ? 'Ürün başarıyla güncellendi!' : 'Ürün başarıyla eklendi!')
      if (ozet?.deactivated) {
        toast(`${ozet.deactivated} stok seçeneği geçmiş kayıtlarda kullanıldığı için silinmedi, pasifleştirildi.`)
      }
    } catch (error: unknown) {
      console.error('Ürün kayıt hatası:', error)
      toast.error('Kaydedilmedi: ' + (error instanceof Error ? error.message : 'Bilinmeyen hata'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDeactivate(urun: { id: string; urun_adi: string }) {
    if (saving || !confirm(`${urun.urun_adi} ürününü satıştan kaldırıp pasifleştirmek istiyor musunuz?`)) return
    setSaving(true)
    try {
      await deactivateProduct(supabase, urun.id)
      await loadData()
      toast.success('Ürün pasifleştirildi; stok, görsel ve sipariş geçmişi korundu.')
    } catch (error: unknown) {
      toast.error('Ürün pasifleştirilemedi: ' + (error instanceof Error ? error.message : 'Bilinmeyen hata'))
    } finally {
      setSaving(false)
    }
  }

  function handleEdit(urun: any) {
    const istek = ++duzenlemeIstegi.current
    setEditingId(urun.id)
    setFormData({
      urun_adi: urun.urun_adi,
      aciklama: urun.aciklama || '',
      kategori_id: urun.kategori_id || '',
      marka_id: urun.marka_id || '',
      aktif_durum: urun.aktif_durum !== false
    })
    // Önceki üründen stok/görsel durumu taşınmasın.
    setStoklar([])
    setUrunGorselleri([])
    setFormYukleniyor(true)
    setModalOpen(true)

    Promise.all([
      supabase.from('urun_stoklari')
        .select('id, urun_id, birim_turu, birim_adedi, birim_adedi_turu, stok_miktari, stok_birimi, min_siparis_miktari, stok_grubu, aktif_durum, xml_export, xml_imported, kaynak_stok_id')
        .eq('urun_id', urun.id)
        .order('created_at', { ascending: true }),
      supabase.from('urun_gorselleri').select('gorsel_url, sira_no').eq('urun_id', urun.id).order('sira_no', { ascending: true }),
      // Ham toptan ve perakende fiyatlar yalnız yönetici RPC'sinden okunur.
      loadAdminStockPrices(supabase, [urun.id]).then((prices) => ({ prices, error: null }), (error) => ({ prices: null, error }))
    ]).then(([stokRes, gorselRes, fiyatRes]) => {
      if (istek !== duzenlemeIstegi.current) return
      if (stokRes.error || gorselRes.error || fiyatRes.error || !fiyatRes.prices) {
        toast.error('Ürün detayları yüklenemedi: ' + (stokRes.error || gorselRes.error || fiyatRes.error)?.message)
        resetForm()
        return
      }
      const data = stokRes.data || []
      setStoklar(data.length > 0 ? data.map(s => {
        const birimTuru = kisaBirim(s.birim_turu)
        // Kg satırı gram kaynağının birimiyle kayıtlı olabilir; formda her zaman kg'dir.
        // Stok birimi yoksa birim türüne göre belirle
        const stokBirimi = birimTuru === 'kg' ? 'kg' : s.stok_birimi ? kisaBirim(s.stok_birimi) : (birimTuru === 'adet' ? 'adet' : 'gr')
        const fiyatBilgisi = fiyatRes.prices?.get(s.id)
        return {
          id: s.id,
          birim_adedi: Number(s.birim_adedi) || 100,
          birim_adedi_turu: s.birim_adedi_turu || s.birim_turu,
          birim_turu: birimTuru,
          fiyat: Number(fiyatBilgisi?.fiyat) || 0,
          perakende_fiyat: fiyatBilgisi?.perakende_fiyat ?? null,
          perakende_ilk: fiyatBilgisi?.perakende_fiyat ?? null,
          otomatik_perakende: fiyatBilgisi?.otomatik_perakende ?? null,
          uygulanan_marj: fiyatBilgisi?.uygulanan_marj ?? null,
          stok_miktari: Number(s.stok_miktari) || 0,
          stok_birimi: stokBirimi,
          min_siparis_miktari: Number(s.min_siparis_miktari) || 1,
          stok_grubu: s.stok_grubu || 'hepsi',
          xml_export: s.xml_export || false,
          aktif_durum: s.aktif_durum !== false,
          xml_imported: s.xml_imported === true,
          kaynak_stok_id: s.kaynak_stok_id ?? null
        }
      }) : [yeniStokSatiri()])
      setUrunGorselleri((gorselRes.data || []).map(g => g.gorsel_url))
      setFormYukleniyor(false)
    })
  }

  const resetForm = useCallback(() => {
    duzenlemeIstegi.current++
    setEditingId(null)
    setFormData({
      urun_adi: '',
      aciklama: '',
      kategori_id: '',
      marka_id: '',
      aktif_durum: true
    })
    setStoklar([yeniStokSatiri()])
    setUrunGorselleri([])
    setFormYukleniyor(false)
    setModalOpen(false)
  }, [])

  function addStok() {
    setStoklar([...stoklar, yeniStokSatiri()])
  }

  function removeStok(index: number) {
    setStoklar(stoklar.filter((_, i) => i !== index))
  }

  function updateStok(index: number, field: keyof StokSatiri, value: unknown) {
    const newStoklar = [...stoklar]
    // NaN kontrolü - eğer value NaN ise 0 kullan
    const safeValue = (typeof value === 'number' && isNaN(value)) ? 0 : value
    newStoklar[index] = { ...newStoklar[index], [field]: safeValue }
    setStoklar(newStoklar)
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 sm:mb-6 lg:mb-8">
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900">Ürün Yönetimi</h1>
        <button
          onClick={() => setModalOpen(true)}
          className="bg-brand text-white px-4 sm:px-6 py-2 sm:py-3 rounded-lg hover:bg-emerald-800 transition flex items-center justify-center space-x-2 w-full sm:w-auto"
        >
          <Plus className="w-5 h-5" />
          <span>Yeni Ürün Ekle</span>
        </button>
      </div>

      <form onSubmit={event => { event.preventDefault(); setPage(1); setSearch(searchInput) }} className="mb-4 flex min-w-0 flex-wrap gap-2">
        <label htmlFor="urun-ara" className="sr-only">Ürün adına göre ara</label>
        <input id="urun-ara" value={searchInput} onChange={event => setSearchInput(event.target.value)} maxLength={100} placeholder="Ürün adına göre ara" className="min-h-10 min-w-0 flex-1 rounded-lg border border-gray-300 px-3" />
        <button type="submit" className="min-h-10 rounded-lg bg-brand px-4 text-white">Ara</button>
        {search && <button type="button" onClick={() => { setSearchInput(''); setSearch(''); setPage(1) }} className="min-h-10 px-3 text-orange-700">Temizle</button>}
      </form>

      <PerakendeMarjPaneli
        markalar={markalar.map(m => ({ id: m.id, ad: m.marka_adi }))}
        kategoriler={kategoriler.map(k => ({ id: k.id, ad: k.kategori_adi }))}
        seciliUrunler={[...seciliUrunler]}
        onSecimiTemizle={() => setSeciliUrunler(new Set())}
        onDegisti={() => void loadData()}
      />

      {seciliUrunler.size > 0 && (
        <div className="mb-4 flex min-w-0 flex-col gap-2 rounded-lg border border-orange-200 bg-orange-50 p-3 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="text-sm font-medium text-gray-900">{seciliUrunler.size} ürün seçili</span>
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
            <button type="button" disabled={xmlTopluKaydediliyor} onClick={() => void xmlTopluAyarla(true)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm text-white disabled:opacity-50">
              <FileCode className="h-4 w-4" aria-hidden="true" /> XML&apos;e ekle
            </button>
            <button type="button" disabled={xmlTopluKaydediliyor} onClick={() => void xmlTopluAyarla(false)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-red-300 bg-white px-4 text-sm text-red-700 disabled:opacity-50">
              <X className="h-4 w-4" aria-hidden="true" /> XML&apos;den çıkar
            </button>
            <button type="button" disabled={xmlTopluKaydediliyor} onClick={() => setSeciliUrunler(new Set())} className="min-h-10 rounded-lg px-3 text-sm text-gray-700 underline disabled:opacity-50">
              Seçimi temizle
            </button>
          </div>
          <p className="text-xs text-gray-600 sm:basis-full">Seçili ürünlerin bütün aktif stok seçenekleri bayi XML&apos;ine eklenir veya çıkarılır. Sayfa değiştirseniz de seçim korunur.</p>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : loadError ? (
        <div className="rounded-lg bg-white p-6 text-center text-red-700">Ürünler yüklenemedi. <button type="button" onClick={() => void loadData()} className="min-h-10 px-2 underline">Tekrar dene</button></div>
      ) : urunler.length === 0 ? (
        <div className="rounded-lg bg-white p-8 text-center text-gray-600">{search ? 'Aramayla eşleşen ürün bulunmuyor' : 'Henüz ürün bulunmuyor'}</div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm overflow-x-auto" role="region" tabIndex={0} aria-label="Ürün listesi, yatay kaydırılabilir">
          <table className="w-full min-w-[800px]">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="w-12 px-3 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={sayfadakilerSecili}
                    onChange={e => urunler.forEach(urun => secimDegistir(urun.id, e.target.checked))}
                    className="h-5 w-5 rounded"
                    aria-label="Bu sayfadaki bütün ürünleri seç"
                  />
                </th>
                <th className="w-20 px-2 py-3 text-left text-xs font-medium text-gray-500 uppercase">Görsel</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ürün Adı</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Kategori</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Marka</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Marj</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">XML</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Durum</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {urunler.map((urun) => (
                <tr key={urun.id} className={seciliUrunler.has(urun.id) ? 'bg-orange-50' : undefined}>
                  <td className="px-3 py-4">
                    <input
                      type="checkbox"
                      checked={seciliUrunler.has(urun.id)}
                      onChange={e => secimDegistir(urun.id, e.target.checked)}
                      className="h-5 w-5 rounded"
                      aria-label={`${urun.urun_adi} ürününü seç`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <SiteImage
                      src={urun.ana_gorsel_url || (typeof urun.urun_gorselleri?.[0] === 'string' ? urun.urun_gorselleri[0] : urun.urun_gorselleri?.[0]?.gorsel_url) || ''}
                      alt={urun.urun_adi}
                      sizes="56px"
                      className="h-14 w-14 shrink-0 rounded-md border border-gray-200 bg-white object-contain"
                    />
                  </td>
                  <td className="min-w-64 px-6 py-4 text-sm font-medium text-gray-900">
                    <span className="block break-words">{urun.urun_adi}</span>
                    {urun.aciklama?.trim()
                      ? <span className="mt-1 line-clamp-2 max-w-sm text-xs font-normal text-gray-600">{urun.aciklama}</span>
                      : <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-normal text-amber-900">Açıklama yok</span>}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{urun.kategoriler?.kategori_adi}</td>
                  <td className="px-6 py-4 text-sm text-gray-600">{urun.markalar?.marka_adi}</td>
                  <td className="px-6 py-4 text-sm whitespace-nowrap">
                    {urunMarjlari.has(urun.id) ? (
                      <span className={urunMarjlari.get(urun.id)?.kaynak === 'genel' ? 'text-gray-600' : 'font-medium text-orange-800'}>
                        × {formatMarkup(urunMarjlari.get(urun.id)?.marj)} <span className="text-xs text-gray-500">({markupSourceLabel(urunMarjlari.get(urun.id)?.kaynak)})</span>
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-6 py-4 text-sm whitespace-nowrap">
                    {(() => {
                      const xml = urunXmlDurumu.get(urun.id)
                      if (!xml || xml.xml === 0) return <span className="text-gray-400">—</span>
                      return (
                        <span className="rounded-full bg-blue-100 px-2 py-1 text-xs text-blue-800">
                          XML&apos;de{xml.xml < xml.toplam ? ` (${xml.xml}/${xml.toplam})` : ''}
                        </span>
                      )
                    })()}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    <span className={`px-2 py-1 rounded-full text-xs ${urun.aktif_durum ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {urun.aktif_durum ? 'Aktif' : 'Pasif'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm space-x-2">
                    <button
                      type="button"
                      onClick={() => handleEdit(urun)}
                      className="min-h-10 text-blue-600 hover:text-blue-700"
                    >
                      <Edit className="w-4 h-4 inline" /> Düzenle
                    </button>
                    {urun.aktif_durum && <button
                      type="button"
                      onClick={() => handleDeactivate(urun)}
                      disabled={saving}
                      className="min-h-10 text-red-600 hover:text-red-700 disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4 inline" /> Pasifleştir
                    </button>}
                    <button
                      type="button"
                      onClick={() => window.open(productPath(urun), '_blank')}
                      className="min-h-10 text-green-600 hover:text-green-700"
                      title="Ürünü önizle"
                    >
                      <ExternalLink className="w-4 h-4 inline" /> Ön İzleme
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loadError && totalCount > 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-700">
        <span>{totalCount} ürün · Sayfa {page} / {Math.ceil(totalCount / MANAGEMENT_PAGE_SIZE)}</span>
        <div className="flex gap-2">
          <button type="button" disabled={loading || page === 1} onClick={() => setPage(value => value - 1)} className="min-h-10 rounded-lg border px-3 disabled:opacity-50">Önceki</button>
          <button type="button" disabled={loading || page * MANAGEMENT_PAGE_SIZE >= totalCount} onClick={() => setPage(value => value + 1)} className="min-h-10 rounded-lg border px-3 disabled:opacity-50">Sonraki</button>
        </div>
      </div>}

      {/* Modal */}
      <AccessibleModal open={modalOpen} onClose={resetForm} title={editingId ? 'Ürün Düzenle' : 'Yeni Ürün Ekle'} className="max-w-2xl">

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Ürün Adı</label>
                  <input
                    type="text"
                    value={formData.urun_adi}
                    onChange={(e) => setFormData({ ...formData, urun_adi: e.target.value })}
                    required
                    minLength={3}
                    maxLength={200}
                    title="En az 3, en fazla 200 karakter"
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700"
                  />
                  <p className="text-xs text-gray-500 mt-1">En az 3, en fazla 200 karakter</p>
                </div>

                <div>
                  <label htmlFor="urun-aciklama" className="block text-sm font-medium text-gray-700 mb-2">Açıklama</label>
                  {/* Üst sınır sunucudaki admin_save_product sınırıyla aynıdır; 500'den uzun metinler de düzenlenebilir. */}
                  <textarea
                    id="urun-aciklama"
                    aria-describedby="urun-aciklama-notu"
                    value={formData.aciklama}
                    onChange={(e) => setFormData({ ...formData, aciklama: e.target.value })}
                    rows={8}
                    maxLength={10000}
                    placeholder="Bu ürünün açıklaması yok"
                    className="w-full resize-y px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700"
                  />
                  <p id="urun-aciklama-notu" className="mt-1 text-xs text-gray-500">{formData.aciklama.length} karakter · Ürün sayfasında ve bayi XML&apos;inde görünür. &quot;İyi gelir, tedavi eder&quot; gibi sağlık ifadeleri yazmayın.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Kategori</label>
                    <select
                      value={formData.kategori_id}
                      onChange={(e) => setFormData({ ...formData, kategori_id: e.target.value })}
                      required
                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700"
                    >
                      <option value="">Seçiniz</option>
                      {kategoriler.map(k => (
                        <option key={k.id} value={k.id}>{k.kategori_adi}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Marka</label>
                    <select
                      value={formData.marka_id}
                      onChange={(e) => setFormData({ ...formData, marka_id: e.target.value })}
                      required
                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700"
                    >
                      <option value="">Seçiniz</option>
                      {markalar.map(m => (
                        <option key={m.id} value={m.id}>{m.marka_adi}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.aktif_durum}
                    onChange={(e) => setFormData({ ...formData, aktif_durum: e.target.checked })}
                    className="w-4 h-4 text-orange-600 rounded"
                  />
                  <label className="ml-2 text-sm text-gray-700">Aktif</label>
                </div>

                {/* Ürün Görselleri */}
                <div className="border-t pt-4">
                  <h3 className="font-semibold text-gray-900 mb-4">Ürün Görselleri (Maksimum 10)</h3>
                  <ImageUpload
                    maxFiles={10}
                    bucketName="urun-gorselleri"
                    onUploadComplete={(urls) => setUrunGorselleri(urls)}
                    existingImages={urunGorselleri}
                    maxSizeMB={8}
                  />
                  <p className="text-xs text-gray-500 mt-2">İlk görsel ürün kartlarında ana görsel olarak gösterilecektir.</p>
                </div>

                {/* Stok Bilgileri */}
                <div className="border-t pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h3 className="font-semibold text-gray-900">Stok Seçenekleri</h3>
                    <button
                      type="button"
                      onClick={addStok}
                      disabled={formYukleniyor}
                      className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-orange-600 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-50"
                    >
                      + Stok Ekle
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mb-4 break-words">
                    Mevcut seçenekler aynı kimlikle güncellenir. Sipariş veya stok geçmişi olan seçenek silinmez, pasifleştirilir.
                    XML ile gelen satırlarda miktar, fiyat ve birim muhasebe XML&apos;inden yönetilir.
                  </p>

                  {formYukleniyor && (
                    <div className="py-6 text-center text-sm text-gray-500" role="status">Stok seçenekleri yükleniyor…</div>
                  )}

                  {stoklar.map((stok, index) => {
                    // Birim türüne göre stok birimi seçeneklerini belirle
                    let stokBirimiSecenekleri
                    if (stok.birim_turu === 'adet') {
                      stokBirimiSecenekleri = [{ value: 'adet', label: 'Adet' }]
                    } else if (stok.birim_turu === 'gr') {
                      stokBirimiSecenekleri = [
                        { value: 'gr', label: 'GR' },
                        { value: 'kg', label: 'KG' }
                      ]
                    } else if (stok.birim_turu === 'kg') {
                      stokBirimiSecenekleri = [{ value: 'kg', label: 'KG' }]
                    } else {
                      stokBirimiSecenekleri = [{ value: 'gr', label: 'GR' }]
                    }
                    // XML ana stok otoritesi importer'dadır; bu alanlar formdan değiştirilemez.
                    const xmlKilitli = stok.xml_imported === true
                    const gramKaynaklar = stoklar.filter(s => s.birim_turu === 'gr' && s.aktif_durum !== false
                      && (s.stok_grubu === stok.stok_grubu || s.stok_grubu === 'hepsi'))
                    const gramKaynak = stok.kaynak_stok_id
                      ? stoklar.find(s => s.id === stok.kaynak_stok_id)
                      : gramKaynaklar.length === 1 ? gramKaynaklar[0] : null
                    const turetilmisKgFiyat = stok.birim_turu === 'kg' && gramKaynak
                      ? Number(gramKaynak.fiyat) * 1000 * Number(stok.birim_adedi)
                      : null
                    const satirNo = index + 1

                    return (
                      <div key={stok.id ?? `yeni-${index}`} className={`grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 p-3 bg-gray-50 rounded-lg ${stok.aktif_durum === false ? 'opacity-70' : ''}`}>
                        {(xmlKilitli || stok.birim_turu === 'kg' || stok.aktif_durum === false) && (
                          <div className="col-span-full flex flex-wrap gap-2 text-xs">
                            {xmlKilitli && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-blue-700">
                                <Lock className="h-3 w-3" aria-hidden="true" /> XML ana stok
                              </span>
                            )}
                            {stok.birim_turu === 'kg' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-amber-800">
                                <Link2 className="h-3 w-3" aria-hidden="true" /> Gram ana stoktan düşer; fiyat gramdan türetilir
                              </span>
                            )}
                            {stok.aktif_durum === false && (
                              <span className="rounded-full bg-gray-200 px-2 py-1 text-gray-700">Pasif</span>
                            )}
                          </div>
                        )}
                        {stok.id && (stoklar.some(s => s.kaynak_stok_id === stok.id) ? (
                          <p className="col-span-full text-xs text-gray-500">
                            Bu gram stok kiloyla satılır; perakende fiyatı &quot;1 kg&quot; seçeneğinden girilir.
                          </p>
                        ) : (
                          <div className="col-span-full flex min-w-0 flex-wrap items-center gap-2 text-sm">
                            <label htmlFor={`perakende-${index}`} className="font-medium text-gray-700">Perakende fiyat (TL)</label>
                            <input
                              id={`perakende-${index}`}
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              placeholder={stok.otomatik_perakende ? String(stok.otomatik_perakende) : 'Otomatik'}
                              value={stok.perakende_fiyat ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : parseFloat(e.target.value)
                                setStoklar(prev => prev.map((s, i) => i === index ? { ...s, perakende_fiyat: val === null || isNaN(val) || val <= 0 ? null : val } : s))
                              }}
                              className="min-h-10 w-32 min-w-0 rounded border px-2 py-1 text-sm"
                            />
                            <span className="min-w-0 break-words text-xs text-gray-500">
                              {stok.perakende_fiyat
                                ? `Elle fiyat kullanılıyor. Otomatik fiyat: ${stok.otomatik_perakende ? formatPrice(stok.otomatik_perakende) : '—'}`
                                : `Boş = otomatik (toptan × ${stok.uygulanan_marj ? formatMarkup(stok.uygulanan_marj) : 'marj'}): ${stok.otomatik_perakende ? formatPrice(stok.otomatik_perakende) : '—'}`}
                            </span>
                          </div>
                        ))}
                        <label className="block min-w-0">
                          <span className="mb-1 block text-xs font-medium text-gray-700">Birim adedi</span>
                          <input
                            type="number"
                            placeholder="100"
                            aria-label={`${satirNo}. seçenek birim adedi`}
                            value={stok.birim_adedi || ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? 0 : parseFloat(e.target.value)
                              updateStok(index, 'birim_adedi', isNaN(val) ? 0 : val)
                            }}
                            required
                            disabled={xmlKilitli}
                            step="0.01"
                            min="0"
                            className="w-full min-w-0 min-h-10 px-2 py-1 border rounded text-sm disabled:bg-gray-100"
                          />
                        </label>
                        <label className="block min-w-0">
                          <span className="mb-1 block text-xs font-medium text-gray-700">Birim türü</span>
                          <select
                            value={stok.birim_turu || 'gr'}
                            aria-label={`${satirNo}. seçenek birim türü`}
                            onChange={(e) => {
                              const yeniBirim = e.target.value
                              const newStoklar = [...stoklar]
                              newStoklar[index] = { ...newStoklar[index], birim_turu: yeniBirim }

                              // Birim türü değiştiğinde stok birimini otomatik ayarla
                              if (yeniBirim === 'adet') {
                                newStoklar[index].stok_birimi = 'adet'
                              } else if (yeniBirim === 'kg') {
                                newStoklar[index].stok_birimi = 'kg'
                                newStoklar[index].birim_adedi = 1
                                newStoklar[index].stok_miktari = 0
                              } else if (yeniBirim === 'gr') {
                                // GR seçildiğinde, eğer stok birimi adet ise gr yap
                                if (newStoklar[index].stok_birimi === 'adet') {
                                  newStoklar[index].stok_birimi = 'gr'
                                }
                                // Aksi halde mevcut değeri koru (gr veya kg)
                              }

                              setStoklar(newStoklar)
                            }}
                            required
                            disabled={xmlKilitli}
                            className="w-full min-w-0 min-h-10 px-2 py-1 border rounded text-sm disabled:bg-gray-100"
                          >
                            <option value="adet">Adet</option>
                            <option value="gr">GR</option>
                            <option value="kg">KG</option>
                          </select>
                        </label>
                        <label className="block min-w-0">
                          <span className="mb-1 block text-xs font-medium text-gray-700">Fiyat (TL)</span>
                          <input
                            type="number"
                            placeholder="0.00"
                            aria-label={`${satirNo}. seçenek fiyatı (TL)`}
                            value={turetilmisKgFiyat ?? (stok.fiyat || '')}
                            onChange={(e) => {
                              const val = e.target.value === '' ? 0 : parseFloat(e.target.value)
                              updateStok(index, 'fiyat', isNaN(val) ? 0 : val)
                            }}
                            required
                            disabled={xmlKilitli || stok.birim_turu === 'kg'}
                            step="0.00001"
                            min="0"
                            className="w-full min-w-0 min-h-10 px-2 py-1 border rounded text-sm disabled:bg-gray-100"
                          />
                        </label>
                        <label className="block min-w-0">
                          <span className="mb-1 block text-xs font-medium text-gray-700">Stok miktarı</span>
                          <input
                            type="number"
                            placeholder={stok.birim_turu === 'kg' ? 'Gramdan' : 'Miktar'}
                            aria-label={`${satirNo}. seçenek stok miktarı`}
                            value={stok.birim_turu === 'kg' ? '' : stok.stok_miktari || ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? 0 : parseFloat(e.target.value)
                              const yeniMiktar = isNaN(val) ? 0 : val
                              // Birim adedi ve stok birimi aynı ise minimum kontrolü
                              if (stok.birim_turu === stok.stok_birimi) {
                                if (yeniMiktar < (stok.birim_adedi || 0)) {
                                  toast.error(`Stok miktarı ${stok.birim_adedi} ${stok.birim_turu?.toUpperCase()}'den küçük olamaz!`)
                                  return
                                }
                              }
                              updateStok(index, 'stok_miktari', yeniMiktar)
                            }}
                            required
                            disabled={xmlKilitli || stok.birim_turu === 'kg'}
                            step="0.001"
                            min={xmlKilitli ? 0 : stok.birim_turu === stok.stok_birimi ? (stok.birim_adedi || 0) : 0}
                            className="w-full min-w-0 min-h-10 px-2 py-1 border rounded text-sm disabled:bg-gray-100"
                          />
                        </label>
                        <label className="block min-w-0">
                          <span className="mb-1 block text-xs font-medium text-gray-700">Stok birimi</span>
                          <select
                            value={stok.stok_birimi || stok.birim_turu || 'gr'}
                            aria-label={`${satirNo}. seçenek stok birimi`}
                            onChange={(e) => updateStok(index, 'stok_birimi', e.target.value)}
                            required
                            disabled={xmlKilitli}
                            className="w-full min-w-0 min-h-10 px-2 py-1 border rounded text-sm disabled:bg-gray-100"
                          >
                            {stokBirimiSecenekleri.map(option => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block min-w-0">
                          <span className="mb-1 block text-xs font-medium text-gray-700">Minimum sipariş</span>
                          <input
                            type="number"
                            placeholder="Min"
                            aria-label={`${satirNo}. seçenek minimum sipariş`}
                            value={stok.min_siparis_miktari || ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? 1 : parseFloat(e.target.value)
                              updateStok(index, 'min_siparis_miktari', isNaN(val) ? 1 : val)
                            }}
                            required
                            min="1"
                            step="1"
                            className="w-full min-w-0 min-h-10 px-2 py-1 border rounded text-sm"
                          />
                        </label>
                        <label className="block min-w-0 col-span-2">
                          <span className="mb-1 block text-xs font-medium text-gray-700">Müşteri grubu</span>
                          <select
                            value={stok.stok_grubu || 'hepsi'}
                            aria-label={`${satirNo}. seçenek müşteri grubu`}
                            onChange={(e) => updateStok(index, 'stok_grubu', e.target.value)}
                            required
                            className="w-full min-w-0 min-h-10 px-2 py-1 border rounded text-sm"
                          >
                            <option value="hepsi">Hepsi</option>
                            <option value="musteri">Müşteri</option>
                            <option value="bayi">Bayi</option>
                          </select>
                        </label>
                        <div className="col-span-full flex items-center gap-5">
                          <label className="inline-flex min-h-10 items-center gap-2 text-sm text-gray-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stok.xml_export || false}
                              onChange={(e) => updateStok(index, 'xml_export', e.target.checked)}
                              className="w-4 h-4 text-orange-600 rounded cursor-pointer"
                            />
                            XML
                          </label>
                          <label className="inline-flex min-h-10 items-center gap-2 text-sm text-gray-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stok.aktif_durum !== false}
                              onChange={(e) => updateStok(index, 'aktif_durum', e.target.checked)}
                              className="w-4 h-4 text-orange-600 rounded cursor-pointer"
                            />
                            Aktif
                          </label>
                          {stoklar.length > 1 && !xmlKilitli && (
                            <button
                              type="button"
                              onClick={() => removeStok(index)}
                              className="ml-auto grid h-10 w-10 place-items-center rounded-lg text-red-600 hover:bg-red-50 hover:text-red-700"
                              aria-label={`${satirNo}. stok seçeneğini kaldır`}
                              title={stok.id ? 'Kaldır (geçmişi varsa pasifleştirilir)' : 'Kaldır'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="flex flex-col-reverse gap-3 pt-4 sm:flex-row">
                  <button
                    type="submit"
                    disabled={saving || formYukleniyor}
                    className="min-h-11 flex-1 bg-brand text-white py-2 rounded-lg hover:bg-emerald-800 transition flex items-center justify-center space-x-2 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Save className="w-5 h-5" />
                    <span>{saving ? 'Kaydediliyor…' : editingId ? 'Güncelle' : 'Kaydet'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="min-h-11 flex-1 bg-gray-200 text-gray-700 py-2 rounded-lg hover:bg-gray-300 transition"
                  >
                    İptal
                  </button>
                </div>
              </form>
      </AccessibleModal>
    </div>
  )
}
