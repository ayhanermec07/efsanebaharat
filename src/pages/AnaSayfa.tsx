import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Leaf, ShieldCheck, Truck } from 'lucide-react'
import CampaignCarousel from '../components/CampaignCarousel'
import CanliDestekWidget from '../components/CanliDestekWidget'
import HomeHero from '../components/HomeHero'
import { Flower, Motif, SectionTitle } from '../components/Motif'
import RecipeGrid from '../components/RecipeGrid'
import type { RecipeCard } from '../lib/recipe'
import { loadRecipes } from '../lib/recipes'
import Shelf, { ShelfSkeleton } from '../components/Shelf'
import { SiteImage } from '../components/SiteImage'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { loadPublicCatalog, type CatalogBrand, type CatalogProduct } from '../lib/catalog'
import { buildCategoryTree } from '../lib/category-hierarchy'
import { formatPrice } from '../lib/currency'
import { homeCampaignAudience, homeCampaignSlides, type CampaignSlide } from '../lib/home-campaigns'
import { categoryPathMap, displayName } from '../lib/seo-paths.mjs'
import { freeShippingLabel, useShippingInfo } from '../lib/shipping'
import { HOME_SHELF as SHELF, loadBestsellers, loadRecommended } from '../lib/storefront-products'
import { publicSupabase } from '../lib/supabase'
import { useCategories } from '../lib/use-categories'
import { visibleSlides } from '../lib/vitrin'
import { getImageUrl } from '../utils/imageUtils'

// Şeritte önce bu kategoriler, bulunmayanların yerine sıradaki ana kategoriler gösterilir.
const RIBBON: Array<[string, string?]> = [['baharatlar'], ['bitkisel yağlar'], ['şekerleme ve lokum', 'Lokum'], ['bitki çayları'], ['sabunlar', 'Sabun'], ['sirkeler']]

type HomeCampaignRow = { id: string; ad: string | null; aciklama: string | null; indirim_tipi: string | null; indirim_degeri: number | null; bitis_tarihi: string; kapsam: string }

export default function AnaSayfa() {
  const { musteriData, user } = useAuth()
  const [banners, setBanners] = useState<CampaignSlide[]>([])
  const [campaign, setCampaign] = useState<HomeCampaignRow | null>(null)
  const [featured, setFeatured] = useState<CatalogProduct[]>([])
  const [brands, setBrands] = useState<CatalogBrand[]>([])
  const [bestsellers, setBestsellers] = useState<any[]>([])
  const [recipes, setRecipes] = useState<RecipeCard[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const customerType = musteriData?.musteri_tipi
  const audience = homeCampaignAudience(customerType)

  useEffect(() => {
    let active = true
    setLoading(true)
    setFailed(false)
    const recommended = loadRecommended(SHELF, customerType).catch(error => { console.error('Önerilen ürünler yüklenemedi:', error); return [] })
    Promise.all([loadPublicCatalog({ limit: 24, sirala: 'yeni', meta: true }), recommended]).then(([page, picked]) => {
      if (!active) return
      const photographed = page.urunler.filter(product => product.ana_gorsel_url || product.urun_gorselleri.length)
      // Önce panelden seçilenler, eksik kalan yerlere en yeni ürünler.
      const rest = [...photographed, ...page.urunler.filter(product => !photographed.includes(product))].filter(product => !picked.some(row => row.id === product.id))
      setFeatured([...picked, ...rest].slice(0, SHELF))
      setBrands(page.markalar || [])
    }).catch(error => {
      console.error('Veri yükleme hatası:', error)
      if (active) setFailed(true)
    }).finally(() => { if (active) setLoading(false) })
    loadBestsellers(SHELF * 2, customerType).then(
      products => { if (active) setBestsellers(products) },
      error => { console.error('Çok satanlar yüklenemedi:', error) },
    )
    return () => { active = false }
  }, [user?.id, customerType, attempt])

  useEffect(() => {
    let active = true
    async function loadCampaigns() {
      const now = new Date().toISOString()
      const { data, error } = await publicSupabase.from('kampanyalar')
        .select('id, ad, aciklama, banner_gorseli, kapsam, kategori_id, marka_id, kod, hedef_grup, sira_no, indirim_tipi, indirim_degeri, bitis_tarihi')
        .eq('aktif', true).eq('anasayfada_goster', true).in('hedef_grup', ['hepsi', audience])
        .lte('baslangic_tarihi', now).gte('bitis_tarihi', now).order('sira_no')
      if (error) throw error
      const rows = data || []
      const artwork = rows.length ? await publicSupabase.from('kampanya_banner')
        .select('id, kampanya_id, gorsel_url, baslik').eq('aktif', true)
        .in('kampanya_id', rows.map(row => row.id)).order('goruntuleme_sirasi').order('id') : null
      if (artwork?.error) console.error('Kampanya bannerları yüklenemedi:', artwork.error)
      if (!active) return
      setBanners(homeCampaignSlides(rows, artwork?.data || []))
      setCampaign((rows[0] as HomeCampaignRow | undefined) || null)
    }
    loadCampaigns().catch(error => { console.error('Ana sayfa kampanyaları yüklenemedi:', error) })
    return () => { active = false }
  }, [audience])

  // Aynı ürün iki rafta birden görünmez.
  const ranked = bestsellers.filter(product => !featured.some(item => item.id === product.id)).slice(0, SHELF)

  useEffect(() => {
    let active = true
    loadRecipes(3).then(rows => { if (active) setRecipes(rows) }, error => { console.error('Tarifler yüklenemedi:', error) })
    return () => { active = false }
  }, [])

  return <>
    <Vitrin />
    <CategoryRibbon />
    <Promises />
    <section className="wrap blockSpace" aria-labelledby="one-cikanlar">
      <SectionTitle id="one-cikanlar" to="/urunler" text="Tüm ürünler">Öne çıkanlar</SectionTitle>
      {loading ? <ShelfSkeleton count={SHELF} />
        : failed ? <div role="alert" className="notice">Ürünler yüklenirken bir hata oluştu.<button type="button" className="link min-h-11" onClick={() => setAttempt(value => value + 1)}>Tekrar dene</button></div>
        : <Shelf products={featured} />}
    </section>
    {banners.length > 0 ? <section className="wrap" aria-label="Kampanyalar"><CampaignCarousel slides={banners} /></section> : campaign && <DealStrip campaign={campaign} />}
    {ranked.length > 0 && <section className="wrap blockSpace" aria-labelledby="cok-satanlar">
      <SectionTitle id="cok-satanlar" to="/en-cok-satan" text="Tümünü gör">Çok satanlar</SectionTitle>
      <Shelf products={ranked} ranked />
    </section>}
    {recipes.length > 0 && <section className="sand" aria-labelledby="tarif-defteri"><div className="wrap blockSpace">
      <SectionTitle id="tarif-defteri" to="/tarifler" text="Tüm tarifler">Tarif defteri</SectionTitle>
      <RecipeGrid recipes={recipes} />
    </div></section>}
    {brands.length > 0 && <section className="wrap blockSpace !pb-0" aria-labelledby="markalar">
      <SectionTitle id="markalar">Markalarımız</SectionTitle>
      <div className="brandStrip">{brands.map(brand => <Link key={brand.id} to={`/urunler?marka=${brand.id}`}>
        {brand.logo_url ? <SiteImage variant="thumb" sizes="110px" src={getImageUrl(brand.logo_url)} alt={displayName(brand.marka_adi)} /> : displayName(brand.marka_adi)}
      </Link>)}</div>
    </section>}
    <CanliDestekWidget />
  </>
}

// Banner'daki ürün satıştan kalkınca (stoğu bitince) kendiliğinden gizlenir, dönünce yine görünür.
function Vitrin() {
  const { vitrin, loading } = useTheme()
  const [onSale, setOnSale] = useState<string[] | null>(null)
  useEffect(() => {
    const ids = [...new Set(vitrin.flatMap(slide => slide.urunId ?? []))]
    if (!ids.length) return
    let active = true
    void publicSupabase.from('urunler').select('id').in('id', ids).eq('aktif_durum', true).then(({ data, error }) => {
      if (error) console.error('Banner ürünleri denetlenemedi:', error)
      else if (active) setOnSale(data.map(row => row.id))
    })
    return () => { active = false }
  }, [vitrin])
  return <HomeHero slides={visibleSlides(vitrin, onSale)} pending={loading} />
}

function CategoryRibbon() {
  const { categories } = useCategories()
  const paths = categoryPathMap(categories)
  const picked = RIBBON.flatMap(([name, label]) => {
    const category = categories.find(item => item.kategori_adi.trim().toLocaleLowerCase('tr') === name)
    return category ? [{ category, label: label || category.kategori_adi }] : []
  })
  for (const { category } of buildCategoryTree(categories)) {
    if (picked.length >= 6) break
    if (!picked.some(item => item.category.id === category.id)) picked.push({ category, label: category.kategori_adi })
  }
  return <nav className="ribbon" aria-label="Öne çıkan kategoriler"><div className="wrap">
    {picked.slice(0, 6).map(({ category, label }) => <Link key={category.id} to={paths.get(category.id) ?? `/urunler?kategori=${category.id}`}><Flower size={18} />{label}</Link>)}
  </div></nav>
}

function Promises() {
  const shipping = useShippingInfo()
  const free = shipping?.freeThreshold ? <><b>{freeShippingLabel(shipping.freeThreshold)}</b> ücretsiz kargo</>
    : shipping?.mode === 'free' ? <><b>Ücretsiz kargo</b> her siparişte</> : <><b>Hızlı kargo</b> Türkiye’nin her yerine</>
  return <div className="promises wrap">
    <div><Truck aria-hidden="true" /><span>{free}</span></div>
    <div><ShieldCheck aria-hidden="true" /><span><b>Güvenli ödeme</b> 3D Secure ile</span></div>
    <div><Leaf aria-hidden="true" /><span><b>Taze paketleme</b> siparişe özel</span></div>
  </div>
}

function DealStrip({ campaign }: { campaign: HomeCampaignRow }) {
  const value = Number(campaign.indirim_degeri)
  const until = new Date(campaign.bitis_tarihi).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
  return <section className="wrap"><Link to={`/urunler?kampanya=${campaign.id}`} className="dealStrip">
    <Motif name="cream-upper" />
    <div className="min-w-0"><span className="label">Kampanya · {until}</span>
      <h3>{campaign.ad || 'Kampanya'} {value > 0 && <em>{campaign.indirim_tipi === 'yuzde' ? `%${value}` : formatPrice(value)} indirim</em>}</h3>
      {campaign.aciklama && <p>{campaign.aciklama}</p>}</div>
    <span className="button">Kampanyayı gör<ArrowRight size={19} aria-hidden="true" /></span>
  </Link></section>
}
