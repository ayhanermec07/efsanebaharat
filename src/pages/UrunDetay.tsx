import { SiteImage } from '../components/SiteImage'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronRight, Package, RotateCcw, ShieldCheck, ShoppingBag, Truck } from 'lucide-react'
import UrunSoruModul from '../components/UrunSoruModul'
import { useAuth } from '../contexts/AuthContext'
import { useSepet } from '../contexts/SepetContext'
import { formatPrice } from '../lib/currency'
import { publicSupabase, supabase } from '../lib/supabase'
import { akilliBirimGoster } from '../utils/birimDonusturucu'
import { getImageUrl } from '../utils/imageUtils'
import { productDetailSizes } from '../utils/media'
import { kademeliIskontoUygula } from '../utils/iskonto'
import { Empty, Flower, Motif, SectionTitle } from '../components/Motif'
import ProductArt from '../components/ProductArt'
import Quantity from '../components/Quantity'
import Shelf from '../components/Shelf'
import AccessibleModal from '../components/admin/AccessibleModal'
import { MOTIF_SIZES, type MotifName } from '../lib/motif-sizes'
import { ziyaretiSay } from '../lib/product-visit'
import { loadProductRecipes } from '../lib/recipes'
import type { RecipeCard } from '../lib/recipe'
import { useStockStatus } from '../lib/stock-status'
import { sharedCategories } from '../lib/use-categories'
import { resolveCategoryTheme } from '../lib/category-artwork'
import { loadPublicCatalog, type CatalogCategory, type CatalogProduct } from '../lib/catalog'
import { applyProductSeo, clearProductSeo } from '../lib/productSeo'
import { publicProductDescription } from '../lib/product-offer'
import { markMissingPage } from '../lib/seo'
import { canSeePrices, PUBLIC_PRICES_ENABLED } from '../lib/price-visibility'
import PriceLocked from '../components/PriceLocked'
import { categoryPathMap, displayName, productIdFromParam, productPath } from '../lib/seo-paths.mjs'
import toast from 'react-hot-toast'
import XmlOrderFields from '../components/XmlOrderFields'
import { useBakiye } from '../lib/bakiye'
import { emptyXmlOrderFields, preferXmlStocks, sendXmlOrder, useXmlOrderOptions, xmlOrderFieldsError } from '../lib/xml-order'
import { shippingSummary, useShippingInfo } from '../lib/shipping'
import { attachViewerPrices, loadViewerPrices, PRODUCT_PUBLIC_COLUMNS, STOREFRONT_STOCK_COLUMNS } from '../lib/stock-prices'

// Kenarı düz kesilmiş çizim boşlukta yarım görünür; başlık yanında yalnız tam çizim kullanılır.
function detailMotif(theme: string): MotifName {
  const names = [`${theme}-upper`, `${theme}-lower`] as MotifName[]
  return names.find(name => MOTIF_SIZES[name] && !MOTIF_SIZES[name][2]) || 'bestseller-left'
}

export default function UrunDetay() {
  const { id: idParam } = useParams()
  const id = productIdFromParam(idParam)
  const location = useLocation()
  const navigate = useNavigate()
  const { sepeteEkle } = useSepet()
  const { user, isAdmin, loading: authLoading, musteriData, grupIskontoOrani, ozelIskontoOrani } = useAuth()
  const fiyatGorunur = canSeePrices({ isAdmin, musteriTipi: musteriData?.musteri_tipi })
  const kargoBilgisi = shippingSummary(useShippingInfo())
  const [urun, setUrun] = useState<any>(null)
  const [secilenStok, setSecilenStok] = useState<any>(null)
  const status = useStockStatus(secilenStok)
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
  const bakiye = useBakiye()
  const [xmlFields, setXmlFields] = useState(emptyXmlOrderFields)
  const [xmlSubmitting, setXmlSubmitting] = useState(false)
  const [benzerUrunler, setBenzerUrunler] = useState<CatalogProduct[]>([])

  useEffect(() => {
    let active = true
    sharedCategories().then(data => { if (active) setCategories(data) }).catch(() => { if (active) setCategories([]) })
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
    setMiktar(1)
    setSecilenStok(null)
    setSecilenGorsel(0)
    if (!id) {
      setLoadState('not-found')
      setLoading(false)
      return
    }
    const priceClient = user ? supabase : publicSupabase
    // Hepsi aynı anda istenir; ürünü bekleyip sonra sormak yavaş bağlantıda sayfayı geciktiriyordu.
    const [{ data: satir, error }, ...results] = await Promise.all([
      supabase.from('urunler').select(`${PRODUCT_PUBLIC_COLUMNS}, kategoriler(*), markalar(*)`).eq('id', id).maybeSingle(),
      supabase.from('urun_gorselleri').select('*').eq('urun_id', id).order('sira_no'),
      supabase.from('urun_stoklari').select(STOREFRONT_STOCK_COLUMNS).eq('urun_id', id).eq('aktif_durum', true),
      loadViewerPrices(priceClient, [id]).then((rows) => ({ data: rows, error: null }), (error) => ({ data: null, error })),
    ])
    const data = satir as any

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

    const [{ data: gorseller, error: gorsellerError }, { data: stokSatirlari, error: stoklarError }, { data: fiyatlar, error: fiyatError }] = results
    if (gorsellerError || stoklarError || fiyatError) {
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
      kategoriler: data.kategoriler || null,
      markalar: data.markalar || null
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
  const publicInStock = publicStockId ? status.inStock : undefined
  const [tarifler, setTarifler] = useState<RecipeCard[]>([])
  const tarifUrunId: string | undefined = urun?.id
  useEffect(() => { if (tarifUrunId && !authLoading && !isAdmin) ziyaretiSay(tarifUrunId) }, [tarifUrunId, authLoading, isAdmin])
  useEffect(() => {
    let active = true
    setTarifler([])
    if (tarifUrunId) loadProductRecipes(tarifUrunId).then(rows => { if (active) setTarifler(rows) }, () => { /* Tarif bağlantısı isteğe bağlıdır. */ })
    return () => { active = false }
  }, [tarifUrunId])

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

  // Aynı kategoriden (yoksa markadan) en fazla 4 benzer ürün; hata sessizce boş raf olur.
  useEffect(() => {
    setBenzerUrunler([])
    if (!urun?.id || (!urun.kategori_id && !urun.marka_id)) return
    const controller = new AbortController()
    loadPublicCatalog(urun.kategori_id ? { kategori: urun.kategori_id, limit: 12 } : { marka: urun.marka_id, limit: 12 }, controller.signal)
      .then(page => setBenzerUrunler(page.urunler.filter(item => item.id !== urun.id).slice(0, 4)))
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
      const siparisNo = await sendXmlOrder([{ urun_id: urun.id, birim_turu: secilenStok.birim_turu, birim_adedi: secilenStok.birim_adedi, birim_adedi_turu: secilenStok.birim_adedi_turu || secilenStok.birim_turu, miktar }], xmlFields, xmlOptions)
      toast.success(`${siparisNo} numaralı siparişiniz oluşturuldu`)
      if (mounted.current) setXmlFields((current) => ({ ...emptyXmlOrderFields, platform: current.platform, carrier: current.carrier, packaging: current.packaging, payment: current.payment }))
    } catch (error: any) {
      toast.error(error.message || 'Sipariş gönderilemedi')
    } finally {
      if (mounted.current) { setXmlSubmitting(false); void bakiye.yenile() }
    }
  }

  // İskelet gerçek sayfayla aynı yerleşimdedir ve ekranı doldurur; ürün gelince içerik zıplamaz.
  if (loading) return <section key="yukleniyor" className="wrap min-h-screen pb-10" role="status" aria-label="Ürün yükleniyor">
    <div className="crumbs min-h-8" />
    <div className="split top"><div className="cardSkeleton"><i /></div><div className="cardSkeleton"><b /><b /><b /></div></div>
  </section>

  if (loadState === 'not-found') return <section className="wrap"><Empty page title="Ürün bulunamadı"><p>Ürün kaldırılmış veya bağlantı geçersiz olabilir.</p><Link className="button" to="/urunler">Ürünlere dön<ArrowRight size={19} aria-hidden="true" /></Link></Empty></section>
  if (loadState === 'error') return <section className="wrap"><Empty page title="Ürün yüklenemedi"><p>Bağlantıyı kontrol edip tekrar deneyin.</p><button type="button" onClick={loadUrun} className="button"><RotateCcw size={18} aria-hidden="true" />Tekrar dene</button></Empty></section>

  const gorseller = urun.urun_gorselleri?.length ? urun.urun_gorselleri : urun.ana_gorsel_url ? [{ id: 'main', gorsel_url: urun.ana_gorsel_url }] : []
  const aciklama = publicProductDescription(urun.aciklama, urun.markalar?.marka_adi)
  const fiyat = iskontoInfo?.varMi ? iskontoInfo.yeniFiyat : Number(secilenStok?.fiyat || 0)
  const minimumMiktar = secilenStok?.min_siparis_miktari || 1
  const detailTheme = resolveCategoryTheme(categories, urun.kategori_id, 'urun_detay_temasi')
  const kategoriYolu = urun.kategoriler?.id ? categoryPathMap(categories).get(urun.kategoriler.id) : null
  const ad = displayName(urun.urun_adi)
  const paket = (stok: any) => akilliBirimGoster(stok.birim_adedi || 1, stok.birim_adedi_turu || stok.birim_turu)
  const xmlToplam = fiyat * miktar + (xmlFields.packaging && xmlOptions ? xmlOptions.packaging_fee * miktar : 0) + Number(xmlOptions?.dropshipping_fee || 0)
  // Yalnız yol gösterir; bakiye sipariş anında sunucuda denetlenir.
  const eksikBakiye = xmlFields.payment === 'bakiye' ? Math.max(0, Math.round((xmlToplam - bakiye.toplam) * 100) / 100) : 0
  const tukendi = status.inStock === false
  const azKaldi = status.inStock && status.left !== undefined && status.left <= 5
  const kunye = [['Kategori', urun.kategoriler?.kategori_adi], ['Marka', urun.markalar?.marka_adi && displayName(urun.markalar.marka_adi)], ['Paket', secilenStok && paket(secilenStok)], ['Ürün kodu', urun.urun_kodu]].filter(([, value]) => value)

  return <>
    <section className="wrap pb-10">
      <nav className="crumbs" aria-label="Sayfa yolu"><Link to="/">Ana sayfa</Link><ChevronRight size={14} aria-hidden="true" /><Link to={kategoriYolu || '/urunler'}>{urun.kategoriler?.kategori_adi || 'Ürünler'}</Link><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{ad}</span></nav>
      <div className="split top">
        <div className="gallery min-w-0">
          <ProductArt product={urun} src={gorseller[secilenGorsel]?.gorsel_url} status={status} discount={fiyatGorunur && iskontoInfo?.varMi ? iskontoInfo.oran : 0} eager
            sizes={productDetailSizes} onOpen={() => setImageOpen(true)} />
          {gorseller.length > 1 && <div className="thumbs">{gorseller.map((gorsel: any, index: number) => <button key={gorsel.id} type="button" className={index === secilenGorsel ? 'on' : ''}
            aria-label={`${index + 1}. görseli göster`} aria-pressed={index === secilenGorsel} onClick={() => setSecilenGorsel(index)}><SiteImage variant="thumb" src={getImageUrl(gorsel.gorsel_url)} alt="" /></button>)}</div>}
        </div>
        <div className="info">
          {detailTheme !== 'plain' && <Motif name={detailMotif(detailTheme)} className="detailMotif" eager />}
          <Link className="label flex min-h-11 items-center gap-2" to={kategoriYolu || '/urunler'}><Flower size={20} />{urun.kategoriler?.kategori_adi || 'Ürünler'}<ChevronRight size={14} aria-hidden="true" /></Link>
          <h1>{ad}</h1>
          {urun.markalar?.marka_adi && <p>{displayName(urun.markalar.marka_adi)}</p>}

          {!fiyatGorunur ? <div className="mt-5">
            {urun.urun_stoklari?.length > 0 && <p className="mb-3">Paket seçenekleri: {urun.urun_stoklari.map(paket).join(', ')}</p>}
            <PriceLocked />
          </div> : <>
            <div className="detailPrice">
              {secilenStok ? <span className="amount big">{iskontoInfo?.varMi && <s>{formatPrice(iskontoInfo.eskiFiyat)}</s>}<span>{formatPrice(fiyat)}</span></span> : <span className="amount big">Satışa hazır paket yok</span>}
              {iskontoInfo?.varMi && <span className="badge deal">%{iskontoInfo.oran} indirim</span>}
            </div>
            <p className="vat">KDV dahil{kargoBilgisi && !isXmlCustomer ? ` · ${kargoBilgisi}` : ''}</p>
            {urun.urun_stoklari?.length > 1 && <div className="filters packs" role="group" aria-label="Paket seçin">{urun.urun_stoklari.map((stok: any) => <button key={stok.id} type="button" className={secilenStok?.id === stok.id ? 'on' : ''}
              aria-pressed={secilenStok?.id === stok.id} onClick={() => selectStok(stok)}>{paket(stok)}</button>)}</div>}
            {secilenStok && status.inStock !== undefined && <p className={`stock ${tukendi ? 'out' : azKaldi ? 'low' : ''}`} role="status"><i />{tukendi ? 'Seçili paket için yeterli stok yok' : azKaldi ? `Stokta son ${status.left} paket` : 'Stokta'}{urun.urun_stoklari.length === 1 && ` · ${paket(secilenStok)}`}</p>}
            {isXmlCustomer ? <div className="sandBox xmlBuy">
              <h2 className="sub">XML siparişi</h2>
              <Quantity value={miktar} min={minimumMiktar} onChange={setMiktar} />
              {xmlOptions ? <XmlOrderFields options={xmlOptions} value={xmlFields} onChange={setXmlFields} unitCount={miktar} bakiye={bakiye.hedef ? bakiye.toplam : null} eksikBakiye={eksikBakiye} onError={message => toast.error(message)} /> : <p className="hint">{xmlOptionsError || 'Sipariş seçenekleri yükleniyor…'}</p>}
              {xmlOptions && secilenStok && (xmlFields.packaging || Number(xmlOptions.dropshipping_fee || 0) > 0) && <p>Tahmini toplam: <strong>{formatPrice(xmlToplam)}</strong> <small>({[xmlFields.packaging && 'ambalaj', Number(xmlOptions.dropshipping_fee || 0) > 0 && `${formatPrice(Number(xmlOptions.dropshipping_fee))} dropshipping bedeli`].filter(Boolean).join(' ve ')} dahil)</small></p>}
              <button type="button" className="button w-full" onClick={() => { void handleXmlOrder() }} disabled={!secilenStok || !xmlOptions || xmlSubmitting || eksikBakiye > 0} aria-busy={xmlSubmitting}><ShoppingBag size={19} aria-hidden="true" />{xmlSubmitting ? 'Gönderiliyor…' : 'Sipariş oluştur'}</button>
            </div> : secilenStok && <>
              {tukendi ? <button type="button" className="button ghost w-full" disabled>Stokta yok</button>
                : <div className="flex flex-wrap gap-2">
                  <Quantity value={miktar} min={minimumMiktar} onChange={setMiktar} />
                  <button type="button" className="button grow" onClick={() => { void handleSepeteEkle() }} disabled={ekleniyor} aria-busy={ekleniyor}>{eklendi ? <Check size={19} aria-hidden="true" /> : <ShoppingBag size={19} aria-hidden="true" />}{eklendi ? 'Sepete eklendi' : 'Sepete ekle'}</button>
                </div>}
              {minimumMiktar > 1 && <p className="hint">En az {minimumMiktar} adet sipariş verilebilir.</p>}
            </>}
          </>}
          <div className="trust"><span><Truck size={18} aria-hidden="true" />Hızlı kargo</span><span><ShieldCheck size={18} aria-hidden="true" />Güvenli ödeme</span><Link to="/iade-iptal-cayma"><Package size={18} aria-hidden="true" />İade koşulları</Link></div>
          {aciklama && <details open><summary>Ürün açıklaması<ChevronDown aria-hidden="true" /></summary><p className="whitespace-pre-line">{aciklama}</p></details>}
          <details open={!aciklama}><summary>Ürün bilgileri<ChevronDown aria-hidden="true" /></summary><dl className="factRows">{kunye.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>
          <details><summary>Teslimat ve iade<ChevronDown aria-hidden="true" /></summary><p>{kargoBilgisi || 'Kargo bedeli sipariş özetinde gösterilir.'} Ayrıntılar: <Link className="link" to="/teslimat-kargo">Teslimat ve kargo</Link>, <Link className="link" to="/iade-iptal-cayma">iade ve iptal</Link>.</p></details>
          {tarifler.length > 0 && <div className="productRecipes"><h2 className="sub">Bu ürünle yapılan tarifler</h2>{tarifler.map(tarif => <Link key={tarif.slug} className="row" to={`/tarif/${tarif.slug}`}>{tarif.ad}<ArrowUpRight aria-hidden="true" /></Link>)}</div>}
        </div>
      </div>
    </section>
    <UrunSoruModul urunId={urun.id} urunAdi={urun.urun_adi} />
    {benzerUrunler.length > 0 && <section className="wrap blockSpace" aria-labelledby="benzer-urunler">
      <SectionTitle id="benzer-urunler" to={kategoriYolu || undefined} text="Tümünü gör">Benzer ürünler</SectionTitle>
      <Shelf products={benzerUrunler} />
    </section>}
    <AccessibleModal open={imageOpen} title={ad} onClose={() => setImageOpen(false)} className="max-w-6xl" closeLabel="Büyük görseli kapat">
      <SiteImage variant="detail" src={getImageUrl(gorseller[secilenGorsel]?.gorsel_url)} alt={ad} className="largeImage" sizes="(min-width: 1280px) 1100px, 95vw" />
    </AccessibleModal>
  </>
}
