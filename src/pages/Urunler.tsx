import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronRight, Loader2, RotateCcw, Search, Tag, X } from 'lucide-react'
import CategoryBanner from '../components/CategoryBanner'
import { Banner, Empty } from '../components/Motif'
import Shelf, { ShelfSkeleton } from '../components/Shelf'
import { useAuth } from '../contexts/AuthContext'
import { buildCategoryTree, flattenCategoryTree, getCategoryPath } from '../lib/category-hierarchy'
import { categoryAbout } from '../lib/seo'
import { categoryPathMap, displayName } from '../lib/seo-paths.mjs'
import { stockStatus } from '../lib/stock-status'
import { sharedCategories } from '../lib/use-categories'
import {
  CATALOG_SORTS,
  isCatalogSort,
  loadPublicCatalog,
  type CatalogBrand,
  type CatalogCampaign,
  type CatalogCategory,
  type CatalogProduct,
} from '../lib/catalog'

const PAGE_SIZE = 24

type FilterKey = 'q' | 'kategori' | 'marka' | 'kampanya' | 'sirala' | 'stok'

const SORT_LABELS: Record<string, string> = { onerilen: 'Önerilen sıralama', fiyat_artan: 'Önce en düşük fiyat', fiyat_azalan: 'Önce en yüksek fiyat', yeni: 'Önce en yeniler' }

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

// routeCategoryId: /kategori/<slug> sayfasından gelen kategori; filtre değişince okunabilir adrese gidilir.
export default function Urunler({ routeCategory }: { routeCategory?: CatalogCategory } = {}) {
  const routeCategoryId = routeCategory?.id
  const { user, musteriData } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const q = searchParams.get('q') || ''
  const kategori = searchParams.get('kategori') || routeCategoryId || ''
  const marka = searchParams.get('marka') || ''
  const kampanya = searchParams.get('kampanya') || ''
  const siralaParam = searchParams.get('sirala')
  const sirala = isCatalogSort(siralaParam) ? siralaParam : 'onerilen'
  const onlyStock = searchParams.get('stok') === '1'

  const [urunler, setUrunler] = useState<CatalogProduct[]>([])
  const [toplam, setToplam] = useState(0)
  const [sonrakiImlec, setSonrakiImlec] = useState<string | null>(null)
  const [kategoriler, setKategoriler] = useState<CatalogCategory[]>([])
  const [markalar, setMarkalar] = useState<CatalogBrand[]>([])
  const [activeCampaign, setActiveCampaign] = useState<CatalogCampaign | null>(null)
  const [campaignInvalid, setCampaignInvalid] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null)
  const [soldOut, setSoldOut] = useState<ReadonlyMap<string, boolean>>(() => new Map())
  const [stockTarget, setStockTarget] = useState(PAGE_SIZE)
  const [reloadKey, setReloadKey] = useState(0)
  const pageControllerRef = useRef<AbortController | null>(null)
  const metaLoadedRef = useRef(false)
  const categoryTree = useMemo(() => buildCategoryTree(kategoriler), [kategoriler])
  const categoryPath = useMemo(() => getCategoryPath(kategoriler, kategori), [kategoriler, kategori])
  const paths = useMemo(() => categoryPathMap(kategoriler), [kategoriler])
  const chips = useMemo(() => {
    const root = categoryTree.find(node => node.category.id === categoryPath[0]?.id)
    return root ? [root.category, ...root.children.map(node => node.category)] : categoryTree.slice(0, 4).map(node => node.category)
  }, [categoryTree, categoryPath])

  const updateParams = useCallback((values: Partial<Record<FilterKey, string>>, replace = false) => {
    if ('kategori' in values) {
      // Kategori seçimi okunabilir kategori adresine gider (/kategori/<slug>); diğer filtreler korunur.
      const next = new URLSearchParams(searchParams)
      for (const [key, value] of Object.entries(values)) {
        const trimmed = (value || '').trim()
        if (key !== 'kategori' && trimmed && !(key === 'sirala' && trimmed === 'onerilen')) next.set(key, trimmed)
        else next.delete(key)
      }
      const id = (values.kategori || '').trim()
      const path = id ? categoryPathMap(kategoriler).get(id) : '/urunler'
      if (path) {
        const search = next.toString()
        navigate({ pathname: path, search: search ? `?${search}` : '' }, { replace })
        return
      }
      if (!routeCategoryId) {
        if (id) next.set('kategori', id)
        setSearchParams(next, { replace })
        return
      }
    }
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      for (const [key, value] of Object.entries(values)) {
        const trimmed = (value || '').trim()
        if (trimmed && !(key === 'sirala' && trimmed === 'onerilen')) next.set(key, trimmed)
        else next.delete(key)
      }
      return next
    }, { replace })
  }, [setSearchParams, searchParams, kategoriler, navigate, routeCategoryId])

  const viewerKey = `${user?.id || 'anon'}:${musteriData?.musteri_tipi || ''}`

  useEffect(() => {
    const controller = new AbortController()
    pageControllerRef.current?.abort()
    pageControllerRef.current = controller

    setLoading(true)
    setLoadError(null)
    setLoadMoreError(null)
    setCampaignInvalid(false)
    setStockTarget(PAGE_SIZE)

    const includeMeta = !metaLoadedRef.current
    Promise.all([loadPublicCatalog({
      q, kategori, marka, kampanya, sirala,
      limit: PAGE_SIZE,
      meta: includeMeta,
    }, controller.signal), includeMeta ? sharedCategories() : Promise.resolve(null)])
      .then(([page, categories]) => {
        if (controller.signal.aborted) return
        if (categories) setKategoriler(categories)
        if (page.markalar) setMarkalar(page.markalar)
        if (categories && page.markalar) metaLoadedRef.current = true
        setUrunler(page.urunler)
        setToplam(page.toplam)
        setSonrakiImlec(page.sonrakiImlec)
        setActiveCampaign(page.kampanya)
        setCampaignInvalid(page.kampanyaGecersiz)
      })
      .catch((error) => {
        if (controller.signal.aborted || isAbortError(error)) return
        console.error('Ürün yükleme hatası:', error)
        setUrunler([])
        setToplam(0)
        setSonrakiImlec(null)
        setLoadError('Ürünler şu anda yüklenemedi. Lütfen tekrar deneyin.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [q, kategori, marka, kampanya, sirala, viewerKey, reloadKey])

  async function loadMore() {
    if (!sonrakiImlec || loadingMore) return
    const controller = pageControllerRef.current
    setLoadingMore(true)
    setLoadMoreError(null)
    try {
      const page = await loadPublicCatalog({
        q, kategori, marka, kampanya, sirala, imlec: sonrakiImlec, limit: PAGE_SIZE,
      }, controller?.signal)
      if (controller?.signal.aborted) return
      setUrunler((current) => {
        const seen = new Set(current.map((urun) => urun.id))
        return [...current, ...page.urunler.filter((urun) => !seen.has(urun.id))]
      })
      setToplam(page.toplam)
      setSonrakiImlec(page.sonrakiImlec)
    } catch (error) {
      if (controller?.signal.aborted || isAbortError(error)) return
      console.error('Sonraki sayfa yükleme hatası:', error)
      setLoadMoreError('Sonraki ürünler yüklenemedi.')
    } finally {
      if (!controller?.signal.aborted) setLoadingMore(false)
    }
  }

  // "Stoktakiler": yüklenen ürünlerin stok durumu toplu sorulur, tükenenler elenir; liste dolana kadar sonraki sayfa alınır.
  useEffect(() => {
    if (!onlyStock) return
    let active = true
    const missing = urunler.filter(urun => !soldOut.has(urun.id))
    if (!missing.length) return
    void Promise.all(missing.map(async urun => {
      const states = await Promise.all(urun.urun_stoklari.map(stock => stockStatus(stock)))
      return [urun.id, states.length === 0 || states.every(state => state.inStock === false)] as const
    })).then(entries => { if (active) setSoldOut(current => new Map([...current, ...entries])) })
    return () => { active = false }
  }, [onlyStock, urunler, soldOut])
  const visible = onlyStock ? urunler.filter(urun => soldOut.get(urun.id) === false) : urunler
  const checkingStock = onlyStock && urunler.some(urun => !soldOut.has(urun.id))
  const needsMoreStock = onlyStock && !loading && !loadingMore && !checkingStock && !loadMoreError && Boolean(sonrakiImlec) && visible.length < stockTarget
  const loadMoreRef = useRef(loadMore)
  loadMoreRef.current = loadMore
  useEffect(() => { if (needsMoreStock) void loadMoreRef.current() }, [needsMoreStock])

  const clearFilters = () => {
    updateParams({ q: '', kategori: '', marka: '', kampanya: '', sirala: '', stok: '' })
  }
  const showMore = () => {
    setStockTarget(value => value + PAGE_SIZE)
    if (!onlyStock || visible.length >= stockTarget) void loadMore()
  }

  const hasFilters = Boolean(q || kategori || marka || kampanya || onlyStock)
  const bannerCategory = categoryPath[0] || routeCategory
  const current = categoryPath[categoryPath.length - 1] || routeCategory
  const about = current && !q ? categoryAbout(current.kategori_adi, current.aciklama) : null
  const campaignForCards = activeCampaign
    ? { indirim_tipi: activeCampaign.indirim_tipi, indirim_degeri: Number(activeCampaign.indirim_degeri) }
    : null
  const href = (id: string) => paths.get(id) ?? `/urunler?kategori=${id}`

  return <section className="wrap catalog blockSpace">
    {current && categoryPath.length > 1 && <nav className="crumbs !mt-0" aria-label="Kategori yolu">
      <Link to="/">Ana sayfa</Link>
      {categoryPath.map((category, index) => <span key={category.id} className="crumb"><ChevronRight size={14} aria-hidden="true" />{index < categoryPath.length - 1 ? <Link to={href(category.id)}>{category.kategori_adi}</Link> : <b aria-current="page">{category.kategori_adi}</b>}</span>)}
    </nav>}
    {q ? <Banner title={`“${q}” için sonuçlar`} />
      : bannerCategory ? <CategoryBanner key={bannerCategory.id} category={bannerCategory} categories={kategoriler.length ? kategoriler : [bannerCategory]} themeCategoryId={kategori} contentCategory={current} />
      : <Banner title={activeCampaign ? activeCampaign.ad || activeCampaign.baslik || 'Kampanyalı ürünler' : 'Tüm ürünler'} />}

    <form className="inlineSearch" role="search" onSubmit={event => { event.preventDefault(); updateParams({ q: String(new FormData(event.currentTarget).get('q') || '') }) }}>
      <Search size={19} aria-hidden="true" />
      <input name="q" type="search" defaultValue={q} key={q} placeholder={loading ? 'Bu listede ara' : `Bu listede ara (${toplam} ürün)`} aria-label="Katalogda ara" />
      {q && <button type="button" className="clear" onClick={() => updateParams({ q: '' })}>Temizle</button>}
      <button className="icon" aria-label="Listede ara"><ChevronRight size={20} aria-hidden="true" /></button>
    </form>

    <div className="filters" role="group" aria-label="Ürün filtreleri">
      <div className="chips">
        <Link className={!kategori ? 'on' : ''} aria-current={!kategori ? 'page' : undefined} to="/urunler">Tüm ürünler</Link>
        {chips.map(category => <Link key={category.id} className={category.id === kategori ? 'on' : ''} aria-current={category.id === kategori ? 'page' : undefined} to={href(category.id)}>{category.kategori_adi}</Link>)}
      </div>
      <div className="filterTools">
        <label className="pickBox"><select aria-label="Kategori seç" value={kategori} onChange={event => updateParams({ kategori: event.target.value })}>
          <option value="">Tüm kategoriler</option>
          {kategori && !categoryPath.length && <option value={kategori}>Seçili kategori</option>}
          {flattenCategoryTree(categoryTree).map(category => <option key={category.id} value={category.id}>{'\u00a0\u00a0\u00a0'.repeat(getCategoryPath(kategoriler, category.id).length - 1)}{category.kategori_adi}</option>)}
        </select><ChevronDown size={15} aria-hidden="true" /></label>
        <label className="pickBox"><select aria-label="Marka" value={marka} onChange={event => updateParams({ marka: event.target.value })}>
          <option value="">Tüm markalar</option>
          {markalar.map(item => <option key={item.id} value={item.id}>{displayName(item.marka_adi)}</option>)}
        </select><ChevronDown size={15} aria-hidden="true" /></label>
        <label className="check"><input type="checkbox" checked={onlyStock} onChange={event => updateParams({ stok: event.target.checked ? '1' : '' })} />Stoktakiler</label>
        <label className="pickBox"><select aria-label="Sıralama" value={sirala} onChange={event => updateParams({ sirala: event.target.value })}>
          {CATALOG_SORTS.map(sort => <option key={sort.value} value={sort.value}>{SORT_LABELS[sort.value] || sort.label}</option>)}
        </select><ChevronDown size={15} aria-hidden="true" /></label>
        {hasFilters && <button type="button" className="textBtn" onClick={clearFilters}><RotateCcw size={16} aria-hidden="true" />Temizle</button>}
      </div>
    </div>
    {activeCampaign && <p className="notice mb-6"><Tag size={17} aria-hidden="true" /><span>{activeCampaign.ad || activeCampaign.baslik}</span>
      <button type="button" className="icon" aria-label="Kampanya filtresini kaldır" onClick={() => updateParams({ kampanya: '' })}><X size={18} aria-hidden="true" /></button></p>}
    <p className="sr-only" role="status">{loading ? 'Ürünler yükleniyor' : loadError ? 'Ürünler yüklenemedi' : `${toplam} ürün bulundu`}</p>

    {loading || (checkingStock && !visible.length) || (needsMoreStock && !visible.length) ? <ShelfSkeleton />
      : loadError ? <Empty title="Ürünler yüklenemedi"><p>{loadError}</p><button type="button" className="button" onClick={() => setReloadKey(value => value + 1)}><RotateCcw size={18} aria-hidden="true" />Tekrar dene</button></Empty>
      : campaignInvalid ? <Empty title="Kampanya bulunamadı"><p>Bu kampanyanın süresi dolmuş veya hesabınız için geçerli olmayabilir.</p><button type="button" className="button" onClick={() => updateParams({ kampanya: '' })}>Tüm ürünleri göster</button></Empty>
      : visible.length === 0 ? <Empty title="Ürün bulunamadı"><p>Arama veya filtreleri değiştirerek tekrar deneyebilirsiniz.</p>{hasFilters && <button type="button" className="button" onClick={clearFilters}>Filtreleri temizle</button>}</Empty>
      : <>
        <Shelf eager products={visible} kampanya={campaignForCards} />
        {(toplam > PAGE_SIZE || loadMoreError) && <div className="pager text-center">
          <p>{onlyStock ? `Stokta ${visible.length} ürün gösteriliyor` : `${urunler.length} / ${toplam} ürün gösteriliyor`}</p>
          <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, urunler.length / Math.max(toplam, 1) * 100)}%` }} /></div>
          {loadMoreError && <p className="error" role="alert">{loadMoreError}</p>}
          {(sonrakiImlec || loadMoreError) && <button type="button" className="button ghost" onClick={showMore} disabled={loadingMore || !sonrakiImlec} aria-busy={loadingMore}>
            {loadMoreError ? 'Tekrar dene' : 'Daha fazla ürün göster'}{loadingMore ? <Loader2 size={19} className="animate-spin" aria-hidden="true" /> : <ChevronDown size={19} aria-hidden="true" />}
          </button>}
        </div>}
      </>}
    {about && <div className="catText"><h2>{current!.kategori_adi} hakkında</h2><p className="whitespace-pre-line">{about}</p></div>}
  </section>
}
