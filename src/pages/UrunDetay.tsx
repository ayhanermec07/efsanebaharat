import { SiteImage } from '../components/SiteImage'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, Check, ChevronRight, Minus, Plus, RotateCcw, ShoppingBag, Sprout, Truck } from 'lucide-react'
import UrunSoruModul from '../components/UrunSoruModul'
import { useAuth } from '../contexts/AuthContext'
import { useSepet } from '../contexts/SepetContext'
import { formatPrice } from '../lib/currency'
import { publicSupabase, supabase } from '../lib/supabase'
import { akilliBirimGoster } from '../utils/birimDonusturucu'
import { getImageUrl } from '../utils/imageUtils'
import { kademeliIskontoUygula } from '../utils/iskonto'
import CategoryArtwork from '../components/CategoryArtwork'
import AccessibleModal from '../components/admin/AccessibleModal'
import { loadCategories } from '../lib/category-hierarchy'
import { resolveCategoryTheme } from '../lib/category-artwork'
import { loadPublicCatalog, type CatalogCategory, type CatalogProduct } from '../lib/catalog'
import UrunKart from '../components/UrunKart'
import { applyProductSeo, clearProductSeo } from '../lib/productSeo'
import { offerAvailability, publicProductDescription, type StockAvailability } from '../lib/product-offer'
import { markMissingPage } from '../lib/seo'
import { canSeePrices, PUBLIC_PRICES_ENABLED } from '../lib/price-visibility'
import PriceLocked from '../components/PriceLocked'
import { categoryPathMap, displayName, productIdFromParam, productPath } from '../lib/seo-paths.mjs'
import toast from 'react-hot-toast'
import XmlOrderFields from '../components/XmlOrderFields'
import { emptyXmlOrderFields, invokeErrorMessage, preferXmlStocks, useXmlOrderOptions, xmlOrderFieldsError, xmlOrderFieldsPayload } from '../lib/xml-order'
import { shippingSummary, useShippingInfo } from '../lib/shipping'
import { attachViewerPrices, loadViewerPrices, PRODUCT_PUBLIC_COLUMNS, STOREFRONT_STOCK_COLUMNS } from '../lib/stock-prices'

export default function UrunDetay() {
  const { id: idParam } = useParams()
  const id = productIdFromParam(idParam)
  const location = useLocation()
  const navigate = useNavigate()
  const { sepeteEkle } = useSepet()
  const { user, isAdmin, musteriData, grupIskontoOrani, ozelIskontoOrani } = useAuth()
  const fiyatGorunur = canSeePrices({ isAdmin, musteriTipi: musteriData?.musteri_tipi })
  const kargoBilgisi = shippingSummary(useShippingInfo())
  const [urun, setUrun] = useState<any>(null)
  const [secilenStok, setSecilenStok] = useState<any>(null)
  const [publicAvailability, setPublicAvailability] = useState<StockAvailability | null>(null)
  const [miktar, setMiktar] = useState(1)
  const [secilenGorsel, setSecilenGorsel] = useState(0)
  const [eklendi, setEklendi] = useState(false)
  const [ekleniyor, setEkleniyor] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadState, setLoadState] = useState<'ready' | 'not-found' | 'error'>('ready')
  const requestSequence = useRef(0)
  const successTimer = useRef<number>()
  const mounted = useRef(true)
  const [imageOpen, setImageOpen] = useState(false)
  const [categories, setCategories] = useState<CatalogCategory[]>([])
  // XML müşterisi ürün sayfasından doğrudan pazaryeri siparişi verir (sepet yerine).
  const isXmlCustomer = Boolean(user && musteriData?.musteri_tipi === 'xml_musteri')
  const { options: xmlOptions, error: xmlOptionsError } = useXmlOrderOptions(isXmlCustomer)
  const [xmlFields, setXmlFields] = useState(emptyXmlOrderFields)
  const [xmlSubmitting, setXmlSubmitting] = useState(false)
  const [benzerUrunler, setBenzerUrunler] = useState<CatalogProduct[]>([])

  useEffect(() => {
    let active = true
    loadCategories(supabase, true).then(data => { if (active) setCategories(data) }).catch(() => { if (active) setCategories([]) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    mounted.current = true
    setImageOpen(false)
    setEklendi(false)
    setEkleniyor(false)
    return () => { mounted.current = false; window.clearTimeout(successTimer.current) }
  }, [id, musteriData?.musteri_tipi])

  const iskontoInfo = useMemo(() => {
    if (!secilenStok) return null
    return kademeliIskontoUygula(Number(secilenStok.fiyat || 0), grupIskontoOrani, ozelIskontoOrani)
  }, [grupIskontoOrani, ozelIskontoOrani, secilenStok])

  const loadUrun = useCallback(async () => {
    const requestId = ++requestSequence.current
    setLoading(true)
    setLoadState('ready')
    setUrun(null)
    setSecilenStok(null)
    setSecilenGorsel(0)
    if (!id) {
      setLoadState('not-found')
      setLoading(false)
      return
    }
    const { data, error } = await supabase
      .from('urunler')
      .select(PRODUCT_PUBLIC_COLUMNS)
      .eq('id', id)
      .maybeSingle()

    if (requestId !== requestSequence.current) return
    if (error) {
      setLoadState('error')
      setLoading(false)
      return
    }
    if (!data) {
      setLoadState('not-found')
      setLoading(false)
      return
    }

    const musteriTipi = musteriData?.musteri_tipi || 'musteri'

    const priceClient = user ? supabase : publicSupabase
    const results = await Promise.all([
      supabase.from('urun_gorselleri').select('*').eq('urun_id', data.id).order('sira_no'),
      supabase.from('urun_stoklari').select(STOREFRONT_STOCK_COLUMNS).eq('urun_id', data.id).eq('aktif_durum', true),
      loadViewerPrices(priceClient, [data.id]).then((rows) => ({ data: rows, error: null }), (error) => ({ data: null, error })),
      data.kategori_id ? supabase.from('kategoriler').select('*').eq('id', data.kategori_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      data.marka_id ? supabase.from('markalar').select('*').eq('id', data.marka_id).maybeSingle() : Promise.resolve({ data: null, error: null })
    ])
    if (requestId !== requestSequence.current) return
    const [{ data: gorseller, error: gorsellerError }, { data: stokSatirlari, error: stoklarError }, { data: fiyatlar, error: fiyatError }, { data: kategori, error: kategoriError }, { data: marka, error: markaError }] = results
    if (gorsellerError || stoklarError || fiyatError || kategoriError || markaError) {
      setLoadState('error')
      setLoading(false)
      return
    }

    const stoklar = attachViewerPrices(stokSatirlari || [], fiyatlar || [])
    const uygunStoklar = stoklar.filter(s =>
      Number.isFinite(Number(s.fiyat)) && Number(s.fiyat)>0 &&
      (!s.stok_grubu || s.stok_grubu === 'hepsi' || s.stok_grubu === musteriTipi)
    )
    // XML müşterisine aynı birimin hem genel hem XML satırı görünmesin; sunucu XML satırını fiyatlar.
    const filtreliStoklar = musteriTipi === 'xml_musteri' ? preferXmlStocks(uygunStoklar) : uygunStoklar
    if (priceClient === publicSupabase) filtreliStoklar.sort((a, b) => a.id.localeCompare(b.id))

    setUrun({
      ...data,
      publicOffer: priceClient === publicSupabase,
      urun_gorselleri: gorseller || [],
      urun_stoklari: filtreliStoklar,
      kategoriler: kategori,
      markalar: marka
    })

    if (filtreliStoklar.length > 0) {
      setSecilenStok(filtreliStoklar[0])
      setMiktar(filtreliStoklar[0].min_siparis_miktari || 1)
    }
    setLoading(false)
  }, [id, musteriData?.musteri_tipi, user])

  useEffect(() => {
    loadUrun()
  }, [loadUrun])

  useEffect(() => {
    if (!id || loadState === 'not-found') markMissingPage()
  }, [id, loadState, location.pathname])

  const publicStockId: string | undefined = urun?.publicOffer && secilenStok ? secilenStok.id : undefined
  useEffect(() => {
    if (!publicStockId) return
    let active = true
    void Promise.resolve(publicSupabase.rpc('stock_availability', { p_stok_ids: [publicStockId] }, { get: true }))
      .then(({ data, error }) => {
        if (active) setPublicAvailability(error ? null : data?.[0] ?? null)
      }, () => { if (active) setPublicAvailability(null) })
    return () => { active = false }
  }, [publicStockId])

  const publicInStock = publicStockId && publicAvailability?.stok_id === publicStockId
    ? offerAvailability(secilenStok, publicAvailability) : undefined

  useEffect(() => {
    if (!urun) return
    const ilkGorsel = urun.urun_gorselleri?.[0]?.gorsel_url || urun.ana_gorsel_url
    const unit = secilenStok?.birim_adedi_turu || secilenStok?.birim_turu
    applyProductSeo({
      name: urun.urun_adi,
      description: urun.aciklama,
      brand: urun.markalar?.marka_adi,
      category: urun.kategoriler?.kategori_adi,
      image: ilkGorsel ? getImageUrl(ilkGorsel) : null,
      // Google herkese açık bir ziyaretçidir: fiyat yalnız herkese açık fiyat modunda verilir.
      price: PUBLIC_PRICES_ENABLED && publicStockId ? Number(secilenStok.fiyat) : null,
      sku: urun.urun_kodu,
      size: publicStockId && unit && unit !== 'adet' ? akilliBirimGoster(secilenStok.birim_adedi ?? 1, unit) : undefined,
      inStock: publicInStock,
      url: new URL(productPath(urun), window.location.origin).href,
      categoryUrl: urun.kategoriler?.id && categoryPathMap(categories).get(urun.kategoriler.id)
        ? new URL(categoryPathMap(categories).get(urun.kategoriler.id) as string, window.location.origin).href
        : null
    })
    return clearProductSeo
  }, [urun, categories, secilenStok, publicStockId, publicInStock])

  // Aynı kategoriden (yoksa markadan) en fazla 5 benzer ürün; hata sessizce boş raf olur.
  useEffect(() => {
    setBenzerUrunler([])
    if (!urun?.id || (!urun.kategori_id && !urun.marka_id)) return
    const controller = new AbortController()
    loadPublicCatalog(urun.kategori_id ? { kategori: urun.kategori_id, limit: 12 } : { marka: urun.marka_id, limit: 12 }, controller.signal)
      .then(page => setBenzerUrunler(page.urunler.filter(item => item.id !== urun.id).slice(0, 5)))
      .catch(() => { /* öneri rafı isteğe bağlıdır */ })
    return () => controller.abort()
  }, [urun?.id, urun?.kategori_id, urun?.marka_id])

  // Eski /urun/<uuid> ve adı değişmiş adresler okunabilir kalıcı adrese taşınır.
  useEffect(() => {
    if (!urun) return
    const canonical = productPath(urun)
    if (location.pathname !== canonical) navigate(canonical + location.search, { replace: true })
  }, [urun, location.pathname, location.search, navigate])

  function selectStok(stok: any) {
    setSecilenStok(stok)
    setMiktar(Math.max(stok.min_siparis_miktari || 1, miktar))
  }

  async function handleSepeteEkle() {
    if (!urun || !secilenStok || ekleniyor || !fiyatGorunur) return

    const gorsel = getImageUrl(urun.urun_gorselleri?.[0]?.gorsel_url)
    const fiyat = iskontoInfo?.varMi ? iskontoInfo.yeniFiyat : Number(secilenStok.fiyat || 0)

    setEkleniyor(true)
    const requestId = requestSequence.current
    const result = await sepeteEkle({
      stok_varyant_id: secilenStok.id,
      urun_id: urun.id,
      urun_adi: urun.urun_adi,
      birim_turu: secilenStok.birim_turu,
      birim_adedi: secilenStok.birim_adedi,
      birim_adedi_turu: secilenStok.birim_adedi_turu || secilenStok.birim_turu,
      birim_fiyat: fiyat,
      miktar,
      gorsel_url: gorsel,
      min_siparis_miktari: secilenStok.min_siparis_miktari
    })
    if (!mounted.current || requestId !== requestSequence.current) return
    setEkleniyor(false)

    // "Sepete eklendi" yalnız sunucu başarı döndürdüğünde gösterilir.
    if (!result.ok) return
    setEklendi(true)
    window.clearTimeout(successTimer.current)
    successTimer.current = window.setTimeout(() => setEklendi(false), 1500)
  }

  async function handleXmlOrder() {
    if (!urun || !secilenStok || xmlSubmitting) return
    const problem = xmlOrderFieldsError(xmlFields, xmlOptions)
    if (problem) { toast.error(problem); return }
    setXmlSubmitting(true)
    try {
      const { data, error } = await supabase.functions.invoke('xml-musteri-siparis', { body: {
        action: 'create',
        items: [{ urun_id: urun.id, birim_turu: secilenStok.birim_turu, birim_adedi: secilenStok.birim_adedi, birim_adedi_turu: secilenStok.birim_adedi_turu || secilenStok.birim_turu, miktar }],
        ...(await xmlOrderFieldsPayload(xmlFields, xmlOptions)),
      } })
      if (error || data?.error) throw new Error(await invokeErrorMessage(error, data, 'Sipariş gönderilemedi'))
      toast.success(`${data.data.siparisNo} numaralı siparişiniz oluşturuldu`)
      if (mounted.current) setXmlFields((current) => ({ ...emptyXmlOrderFields, platform: current.platform, carrier: current.carrier, packaging: current.packaging }))
    } catch (error: any) {
      toast.error(error.message || 'Sipariş gönderilemedi')
    } finally {
      if (mounted.current) setXmlSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="shop-container py-6 sm:py-8" role="status" aria-label="Ürün yükleniyor">
        <div className="mb-4 h-8" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-10">
          <div className="aspect-square animate-pulse rounded-lg bg-zinc-100" />
          <div className="min-h-72 animate-pulse rounded-lg bg-zinc-100" />
        </div>
      </div>
    )
  }

  if (loadState === 'not-found') return <div className="shop-container py-16 text-center"><h1 className="text-2xl font-bold text-zinc-950">Ürün bulunamadı</h1><p className="mt-2 text-zinc-600">Ürün kaldırılmış veya bağlantı geçersiz olabilir.</p><button type="button" onClick={() => navigate('/urunler')} className="mt-5 min-h-10 rounded-lg bg-zinc-950 px-4 text-white">Ürünlere dön</button></div>
  if (loadState === 'error') return <div className="shop-container py-16 text-center"><AlertCircle className="mx-auto h-10 w-10 text-red-600" /><h1 className="mt-3 text-2xl font-bold text-zinc-950">Ürün yüklenemedi</h1><p className="mt-2 text-zinc-600">Bağlantıyı kontrol edip tekrar deneyin.</p><button type="button" onClick={loadUrun} className="mx-auto mt-5 flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 text-white"><RotateCcw className="h-4 w-4" />Tekrar dene</button></div>

  const gorseller = urun.urun_gorselleri?.length ? urun.urun_gorselleri : urun.ana_gorsel_url ? [{ id: 'main', gorsel_url: urun.ana_gorsel_url }] : []
  const aciklama = publicProductDescription(urun.aciklama, urun.markalar?.marka_adi)
  const fiyat = iskontoInfo?.varMi ? iskontoInfo.yeniFiyat : Number(secilenStok?.fiyat || 0)
  const minimumMiktar = secilenStok?.min_siparis_miktari || 1
  const detailTheme = resolveCategoryTheme(categories, urun.kategori_id, 'urun_detay_temasi')

  const kategoriYolu = urun.kategoriler?.id ? categoryPathMap(categories).get(urun.kategoriler.id) : null

  return (
    <div className="shop-container py-6 sm:py-8">
      <nav aria-label="Konum" className="mb-4 min-w-0 text-sm text-brand-muted">
        <ol className="flex min-w-0 flex-wrap items-center gap-1">
          <li><Link to="/" className="inline-flex min-h-8 items-center hover:text-brand-ink hover:underline">Ana sayfa</Link></li>
          <li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5" /></li>
          {urun.kategoriler?.kategori_adi ? (
            <li className="min-w-0"><Link to={kategoriYolu || '/urunler'} className="inline-flex min-h-8 items-center break-words hover:text-brand-ink hover:underline">{urun.kategoriler.kategori_adi}</Link></li>
          ) : (
            <li><Link to="/urunler" className="inline-flex min-h-8 items-center hover:text-brand-ink hover:underline">Ürünler</Link></li>
          )}
          <li aria-hidden="true"><ChevronRight className="h-3.5 w-3.5" /></li>
          <li aria-current="page" className="min-w-0 truncate font-semibold text-brand-ink">{displayName(urun.urun_adi)}</li>
        </ol>
      </nav>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-10">
        <section className="min-w-0">
          <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
            <div className="aspect-square bg-zinc-100">
              {gorseller.length > 0 ? (
                <button type="button" onClick={() => setImageOpen(true)} aria-label={`${urun.urun_adi} görselini büyük aç`} className="block h-full w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                <SiteImage
                  variant="detail"
                  loading="eager"
                  fetchPriority="high"
                  sizes="(min-width: 1280px) 736px, (min-width: 1024px) calc(100vw - 544px), calc(100vw - 32px)"
                  src={getImageUrl(gorseller[secilenGorsel]?.gorsel_url)}
                  alt={urun.urun_adi}
                  className="h-full w-full object-contain p-3"
                />
                </button>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-brand-soft">
                  <div className="flex h-28 w-28 items-center justify-center rounded-full bg-zinc-950 text-5xl font-bold text-white">
                    {urun.urun_adi?.charAt(0) || 'E'}
                  </div>
                </div>
              )}
            </div>
          </div>

          {gorseller.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {gorseller.map((gorsel: any, index: number) => (
                <button
                  key={gorsel.id}
                  type="button"
                  onClick={() => setSecilenGorsel(index)}
                  className={`h-20 w-20 shrink-0 overflow-hidden rounded-lg border-2 bg-white ${index === secilenGorsel ? 'border-orange-600' : 'border-zinc-200'}`}
                >
                  <SiteImage variant="thumb" src={getImageUrl(gorsel.gorsel_url)} alt={`${urun.urun_adi} ${index + 1}`} className="h-full w-full object-contain p-3" />
                </button>
              ))}
            </div>
          )}
        </section>

        <aside className="min-w-0">
          <div className={`product-purchase-art rounded-lg border p-5 sm:p-6 lg:sticky lg:top-24 ${detailTheme !== 'plain' ? 'has-category-art' : ''}`}>
            <CategoryArtwork theme={detailTheme} part="upper" className="product-upper-art" />
            <div className={detailTheme !== 'plain' ? 'product-heading relative' : ''}>
            <div className="shop-eyebrow">
              <Sprout className="h-4 w-4" />
              {displayName(urun.markalar?.marka_adi || urun.kategoriler?.kategori_adi || 'Efsane Baharat')}
            </div>
            <h1 className="mt-3 break-words text-3xl font-bold leading-tight text-zinc-950 sm:text-4xl">
              {displayName(urun.urun_adi)}
            </h1>
            </div>
            {aciklama && (
              <p className="mt-4 text-sm leading-7 text-zinc-600 sm:text-base">{aciklama}</p>
            )}

            {!fiyatGorunur ? (
              <div className="mt-5">
                {urun.urun_stoklari?.length > 0 && (
                  <p className="mb-3 text-sm text-zinc-600">
                    Paket seçenekleri: {urun.urun_stoklari.map((stok: any) => akilliBirimGoster(stok.birim_adedi || 1, stok.birim_adedi_turu || stok.birim_turu)).join(', ')}
                  </p>
                )}
                <PriceLocked />
              </div>
            ) : (<>
            <div className="product-price-panel mt-5">
              {iskontoInfo?.varMi ? (
                <>
                  <div className="text-sm font-bold text-zinc-500 line-through">{formatPrice(iskontoInfo.eskiFiyat)}</div>
                  <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
                    <span className="text-3xl font-bold text-zinc-950">{secilenStok ? formatPrice(fiyat) : 'Satışa hazır seçenek yok'}</span>
                    <span className="rounded-full bg-brand-clay px-3 py-1 text-xs font-bold text-white">%{iskontoInfo.oran} indirim</span>
                  </div>
                </>
              ) : (
                <span className="text-3xl font-bold text-zinc-950">{secilenStok ? formatPrice(fiyat) : 'Satışa hazır seçenek yok'}</span>
              )}
              {secilenStok && <p className="mt-2 text-xs font-semibold text-zinc-500">KDV dahil</p>}
              {publicInStock === false && <p className="mt-2 text-sm text-zinc-600">Seçili paket için yeterli stok yok.</p>}
            </div>
            {kargoBilgisi && !isXmlCustomer && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-brand-soft/60 px-3 py-2 text-sm text-brand-ink">
                <Truck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{kargoBilgisi}</span>
              </p>
            )}

            {urun.urun_stoklari && urun.urun_stoklari.length > 0 && (
              <div className="mt-6">
                <h2 className="text-sm font-bold text-zinc-950">Paket / gramaj seçin</h2>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {urun.urun_stoklari.map((stok: any) => {
                    const stokIskontoInfo = kademeliIskontoUygula(Number(stok.fiyat || 0), grupIskontoOrani, ozelIskontoOrani)
                    const stokFiyat = stokIskontoInfo.varMi ? stokIskontoInfo.yeniFiyat : Number(stok.fiyat || 0)

                    return (
                      <button
                        key={stok.id}
                        type="button"
                        onClick={() => selectStok(stok)}
                        className={`min-h-[56px] rounded-lg border p-2 text-left transition ${secilenStok?.id === stok.id
                          ? 'border-emerald-700 bg-emerald-50 shadow-sm'
                          : 'border-zinc-200 bg-white hover:border-orange-300'
                          }`}
                      >
                        <div className="font-bold text-zinc-950">
                          {akilliBirimGoster(stok.birim_adedi || 1, stok.birim_adedi_turu || stok.birim_turu)}
                        </div>
                        <div className="mt-1 text-sm font-bold text-orange-700">{formatPrice(stokFiyat)}</div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="product-purchase-finish">
            <div className="product-purchase-controls">
            <div className="mt-6">
              <h2 className="text-sm font-bold text-zinc-950">Miktar</h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMiktar(Math.max(minimumMiktar, miktar - 1))}
                  disabled={miktar <= minimumMiktar}
                  className="grid h-11 w-11 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-800 disabled:opacity-40"
                  aria-label="Miktarı azalt"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  aria-label="Miktar"
                  value={miktar}
                  onChange={(e) => setMiktar(Math.max(minimumMiktar, Number(e.target.value) || minimumMiktar))}
                  min={minimumMiktar}
                  className="shop-input w-24 text-center font-bold"
                />
                <button
                  type="button"
                  onClick={() => setMiktar(miktar + 1)}
                  className="grid h-11 w-11 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-800"
                  aria-label="Miktarı artır"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <span className="text-xs font-semibold text-zinc-500">Min: {minimumMiktar}</span>
              </div>
            </div>

            {isXmlCustomer ? (
              <div className="mt-6 min-w-0">
                {xmlOptions ? <XmlOrderFields options={xmlOptions} value={xmlFields} onChange={setXmlFields} unitCount={miktar} onError={(message) => toast.error(message)} /> : <p className="rounded-lg bg-zinc-50 p-3 text-sm text-zinc-600">{xmlOptionsError || 'Sipariş seçenekleri yükleniyor...'}</p>}
                {xmlOptions && secilenStok && (xmlFields.packaging || Number(xmlOptions.dropshipping_fee || 0) > 0) && <p className="mt-3 text-sm text-zinc-700">Tahmini toplam: <strong>{formatPrice(fiyat * miktar + (xmlFields.packaging ? xmlOptions.packaging_fee * miktar : 0) + Number(xmlOptions.dropshipping_fee || 0))}</strong> <span className="text-xs text-zinc-500">({[xmlFields.packaging && 'ambalaj', Number(xmlOptions.dropshipping_fee || 0) > 0 && `${formatPrice(Number(xmlOptions.dropshipping_fee))} dropshipping bedeli`].filter(Boolean).join(' ve ')} dahil)</span></p>}
                <button
                  type="button"
                  onClick={() => { void handleXmlOrder() }}
                  disabled={!secilenStok || !xmlOptions || xmlSubmitting}
                  aria-busy={xmlSubmitting}
                  className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
                >
                  <ShoppingBag className="h-5 w-5" />
                  {xmlSubmitting ? 'Gönderiliyor...' : 'Sipariş oluştur'}
                </button>
                {urun.urun_kodu && <p className="mt-3 inline-block rounded-md bg-zinc-100 px-2.5 py-1 text-xs font-bold text-zinc-700">Stok kodu: <span className="break-all">{urun.urun_kodu}</span></p>}
              </div>
            ) : (
            <button
              type="button"
              onClick={() => { void handleSepeteEkle() }}
              disabled={!secilenStok || ekleniyor || publicInStock === false}
              aria-busy={ekleniyor}
              className={`product-cart-button mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg px-4 font-bold transition disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 ${eklendi
                ? 'bg-emerald-600 text-white'
                : 'bg-brand text-white hover:bg-emerald-800'
                }`}
            >
              {eklendi ? <Check className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
              {eklendi ? 'Sepete eklendi' : 'Sepete ekle'}
            </button>
            )}

            </div>
            <CategoryArtwork theme={detailTheme} part="lower" className="product-lower-art" />
            </div>
            </>)}

            <div className="mt-6 border-t border-zinc-100 pt-5 text-sm">
              <div className="flex justify-between gap-3 py-2">
                <span className="text-zinc-500">Kategori</span>
                <span className="min-w-0 text-right font-bold text-zinc-900">{urun.kategoriler?.kategori_adi || '-'}</span>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <span className="text-zinc-500">Marka</span>
                <span className="min-w-0 text-right font-bold text-zinc-900">{urun.markalar?.marka_adi ? displayName(urun.markalar.marka_adi) : '-'}</span>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {benzerUrunler.length > 0 && (
        <section aria-labelledby="benzer-urunler" className="mt-10 min-w-0">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 id="benzer-urunler" className="text-2xl font-semibold text-zinc-950">Benzer ürünler</h2>
            {kategoriYolu && <Link to={kategoriYolu} className="shrink-0 text-sm font-semibold text-brand hover:underline">Tümünü gör</Link>}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {benzerUrunler.map(item => <UrunKart key={item.id} urun={item} imageSizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw" />)}
          </div>
        </section>
      )}

      <div className="mt-8">
        <UrunSoruModul urunId={urun.id} urunAdi={urun.urun_adi} />
      </div>
      <AccessibleModal open={imageOpen} title={urun.urun_adi} onClose={() => setImageOpen(false)} className="max-w-6xl" closeLabel="Büyük görseli kapat">
        <SiteImage variant="detail" src={getImageUrl(gorseller[secilenGorsel]?.gorsel_url)} alt={urun.urun_adi} className="product-large-image" sizes="(min-width: 1280px) 1100px, 95vw" />
      </AccessibleModal>
    </div>
  )
}
