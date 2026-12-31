import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, FileCode, Heart, LayoutDashboard, LogOut, Menu, MessageSquare, Package, Percent, Search, ShoppingBag, Store, TrendingUp, User, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useSepet } from '../contexts/SepetContext'
import { useTheme } from '../contexts/ThemeContext'
import { useHasActiveCampaigns } from '../lib/active-campaigns'
import { loadPublicCatalog, type CatalogProduct } from '../lib/catalog'
import { branchCount, loadCategoryCounts } from '../lib/category-counts'
import { buildCategoryTree, flattenCategoryTree } from '../lib/category-hierarchy'
import { formatPrice } from '../lib/currency'
import { useFavorites } from '../lib/favorites'
import { canSeePrices } from '../lib/price-visibility'
import { categoryPathMap, displayName, productPath } from '../lib/seo-paths.mjs'
import { useCategories } from '../lib/use-categories'
import { getImageUrl } from '../utils/imageUtils'
import CategoryNavigation from './CategoryNavigation'
import IconButton from './IconButton'
import { Flower } from './Motif'
import { SiteImage } from './SiteImage'

type Panel = '' | 'Menü' | 'Ara' | 'Kategoriler' | 'Hesabım'

const PANEL_ID = 'ust-menu-paneli'

export default function Header() {
  const { user, isAdmin, musteriData, signOut } = useAuth()
  const { logo, siteInfo } = useTheme()
  const { sepetItems, toplamAdet } = useSepet()
  const { categories, failed, retry } = useCategories()
  const favorites = useFavorites()
  const hasCampaigns = useHasActiveCampaigns()
  const [panel, setPanel] = useState<Panel>('')
  const dialog = useRef<HTMLDialogElement>(null)
  const location = useLocation()

  const tree = useMemo(() => buildCategoryTree(categories), [categories])
  const paths = useMemo(() => categoryPathMap(categories), [categories])
  const shortcuts = useMemo(() => {
    const preferred = ['baharatlar', 'bitki çayları'].flatMap(name => tree.filter(node => node.category.kategori_adi.toLocaleLowerCase('tr') === name))
    return (preferred.length ? preferred : tree.slice(0, 2)).map(node => node.category)
  }, [tree])

  useEffect(() => { setPanel('') }, [location])
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (panel) {
      // Açılır menü sayfayı kilitlemez; bu yüzden showModal değil show kullanılır.
      if (!element.open) element.show()
      element.querySelector<HTMLInputElement>('input[type="search"]')?.focus()
      element.scrollTop = 0
    } else if (element.open) element.close()
  }, [panel])
  const isOpen = panel !== ''
  useEffect(() => {
    if (!isOpen) return
    // Açma düğmeleri hariç: onlar menüyü kendileri kapatır veya değiştirir.
    const outside = (event: Event) => {
      if (event.target instanceof Element && !event.target.closest(`#${PANEL_ID}, [aria-controls="${PANEL_ID}"]`)) setPanel('')
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Ekranda gizli olan düğme odak almaz; görünen düğmeye döner.
      document.querySelectorAll<HTMLElement>(`[aria-controls="${PANEL_ID}"][aria-expanded="true"]`).forEach(button => button.focus())
      setPanel('')
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [isOpen])

  const customer = musteriData?.musteri_tipi
  const admin = isAdmin || customer === 'admin'
  const cartCount = toplamAdet || sepetItems.length
  const accountLinks = user ? [
    { to: '/hesabim', label: 'Hesabım ve siparişler', icon: Package },
    { to: '/sorularim', label: 'Sorularım', icon: MessageSquare },
    ...(customer === 'bayi' ? [{ to: '/bayi-panel', label: 'Bayi paneli', icon: Store }] : []),
    ...(customer === 'xml_musteri' ? [{ to: '/xml-siparis', label: 'XML siparişi oluştur', icon: FileCode }, { to: '/xml-siparislerim', label: 'XML siparişlerim', icon: Package }] : []),
    ...(admin ? [{ to: '/admin', label: 'Yönetim paneli', icon: LayoutDashboard }] : []),
  ] : []
  const href = (id: string) => paths.get(id) ?? `/urunler?kategori=${id}`
  const close = () => setPanel('')
  const opener = (name: Panel) => ({ 'aria-haspopup': 'dialog' as const, 'aria-expanded': panel === name, 'aria-controls': PANEL_ID, onClick: () => setPanel(current => current === name ? '' : name) })
  const retryButton = <button type="button" onClick={retry} className="link min-h-11">Kategoriler yüklenemedi. Tekrar dene</button>

  return <header className="siteHeader">
    <div className="wrap flex items-center justify-between">
      <div className="flex lg:hidden">
        <IconButton label="Menüyü aç" {...opener('Menü')}>{panel === 'Menü' ? <X /> : <Menu />}</IconButton>
        <IconButton label="Ürün ara" {...opener('Ara')}>{panel === 'Ara' ? <X /> : <Search />}</IconButton>
      </div>
      <Link to="/" className="brand" style={{ width: logo.width }} aria-label={`${siteInfo.siteName} ana sayfa`}>
        <SiteImage variant="thumb" loading="eager" src={logo.url ?? undefined} alt={siteInfo.siteName} sizes={`${logo.width}px`} />
      </Link>
      <nav className="hidden items-center lg:flex" aria-label="Ana gezinme">
        <button type="button" className="flex min-h-11 items-center gap-2" {...opener('Kategoriler')}>Kategoriler <ChevronDown size={15} aria-hidden="true" /></button>
        {shortcuts.map((category, index) => <Link key={category.id} to={href(category.id)} className={`min-h-11 items-center ${index ? 'hidden xl:flex' : 'flex'}`}><span className="max-w-[9.5rem] truncate">{category.kategori_adi}</span></Link>)}
        {hasCampaigns
          ? <Link to="/kampanyalar" className="deal flex min-h-11 items-center gap-1"><Percent size={15} aria-hidden="true" />Kampanyalar</Link>
          : <Link to="/en-cok-satan" className="flex min-h-11 items-center">Çok satanlar</Link>}
      </nav>
      <div className="tools flex items-center">
        <Link to="/tarifler" className="book hidden min-h-11 items-center gap-2 xl:flex"><BookOpen size={19} aria-hidden="true" />Tarif Defteri</Link>
        <button type="button" className="searchButton hidden min-h-11 items-center gap-2 lg:flex" {...opener('Ara')}><Search size={21} aria-hidden="true" /> Ara</button>
        {user
          ? <IconButton label="Hesabım" {...opener('Hesabım')}><User /><i className="dot" /></IconButton>
          : <Link to="/giris" className="icon" aria-label="Giriş yap" title="Giriş yap"><User /></Link>}
        <Link to="/favoriler" className="icon fav" aria-label={`Favorilerim, ${favorites.length} ürün`} title="Favorilerim"><Heart fill={favorites.length ? 'currentColor' : 'none'} /></Link>
        <Link to="/sepet" className="icon" aria-label={`Sepet, ${cartCount} ürün`} title="Sepet"><ShoppingBag />{cartCount > 0 && <b>{cartCount > 99 ? '99+' : cartCount}</b>}</Link>
      </div>
      <dialog ref={dialog} id={PANEL_ID} onClose={close} aria-label={panel || 'Menü'} className={`headerPanel ${panel === 'Kategoriler' ? 'wide' : panel === 'Hesabım' ? 'account' : ''}`}>
        {panel && <div className="box">
          {panel === 'Ara' && <SearchPanel />}
          {panel === 'Hesabım' && <div>
            <p className="hint break-words">{user?.email}</p>
            <AccountRows links={accountLinks} onSignOut={() => { close(); void signOut() }} />
          </div>}
          {panel === 'Menü' && <>
            <div className="quick mb-4 grid grid-cols-2 gap-2">
              {!user && <Link to="/giris"><User size={19} aria-hidden="true" />Giriş yap</Link>}
              <Link to="/favoriler"><Heart size={19} aria-hidden="true" />Favorilerim</Link>
              {hasCampaigns && <Link to="/kampanyalar"><Percent size={19} aria-hidden="true" />Kampanyalar</Link>}
              <Link to="/en-cok-satan"><TrendingUp size={19} aria-hidden="true" />Çok satanlar</Link>
              <Link to="/tarifler"><BookOpen size={19} aria-hidden="true" />Tarif Defteri</Link>
            </div>
            {user && <><span className="label">Hesabım</span><AccountRows links={accountLinks} onSignOut={() => { close(); void signOut() }} /></>}
            <span className="label mt-5 block">Kategoriler</span>
            {failed ? retryButton : <CategoryNavigation nodes={tree} onNavigate={close} paths={paths} />}
            <Link className="row" to="/urunler">Tüm ürünler<ArrowUpRight aria-hidden="true" /></Link>
            <Link className="row" to="/bize-ulasin">Bize ulaşın<ArrowUpRight aria-hidden="true" /></Link>
          </>}
          {panel === 'Kategoriler' && (failed ? retryButton : <CategoryGrid categories={categories} href={href} />)}
        </div>}
      </dialog>
    </div>
  </header>
}

function AccountRows({ links, onSignOut }: { links: Array<{ to: string; label: string; icon: typeof User }>; onSignOut: () => void }) {
  return <>
    {links.map(({ to, label, icon: Icon }) => <Link key={to} className="row" to={to}><Icon className="!ml-0" aria-hidden="true" />{label}<ArrowUpRight aria-hidden="true" /></Link>)}
    <button type="button" className="row w-full text-left" onClick={onSignOut}><LogOut className="!ml-0" aria-hidden="true" />Çıkış yap</button>
  </>
}

function CategoryGrid({ categories, href }: { categories: Parameters<typeof buildCategoryTree>[0]; href: (id: string) => string }) {
  const [counts, setCounts] = useState<Map<string, number> | null>(null)
  useEffect(() => {
    let active = true
    loadCategoryCounts().then(value => { if (active) setCounts(value) }, () => { /* Sayı yüklenemezse liste sayısız gösterilir. */ })
    return () => { active = false }
  }, [])
  if (!categories.length) return <p className="py-6" role="status">Kategoriler hazırlanıyor…</p>
  const total = counts ? [...counts.values()].reduce((sum, value) => sum + value, 0) : 0
  return <div className="catGrid grid gap-x-6 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
    <div className="catCell"><Link className="row" to="/urunler"><Flower size={16} />Tüm ürünler{total > 0 && <span>{total}</span>}</Link></div>
    {buildCategoryTree(categories).map(({ category, children }) => <div key={category.id} className="catCell">
      <Link className="row" to={href(category.id)}><Flower size={16} />{category.kategori_adi}{counts && <span>{branchCount(categories, counts, category.id)}</span>}</Link>
      {children.length > 0 && <p className="subCats">{flattenCategoryTree(children).map(child => <Link key={child.id} to={href(child.id)}>{child.kategori_adi}</Link>)}</p>}
    </div>)}
  </div>
}

function SearchPanel() {
  const { isAdmin, musteriData } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CatalogProduct[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const term = query.trim()
  const showPrice = canSeePrices({ isAdmin, musteriTipi: musteriData?.musteri_tipi })

  // Boşken öneri, en az iki harfte sunucu araması; eski yanıt yenisinin üstüne yazamaz.
  const search = term.length >= 2 ? term : ''
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    const timer = setTimeout(() => {
      loadPublicCatalog({ q: search, limit: search ? 6 : 5 }, controller.signal).then(
        page => { if (!controller.signal.aborted) { setResults(page.urunler); setState('ready') } },
        () => { if (!controller.signal.aborted) { setResults([]); setState('error') } },
      )
    }, search ? 250 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [search])

  return <>
    <form className="search flex items-center gap-3" role="search" onSubmit={event => { event.preventDefault(); if (term) navigate(`/urunler?q=${encodeURIComponent(term)}`) }}>
      <Search size={20} aria-hidden="true" />
      <input type="search" aria-label="Ürün ara" placeholder="Baharat veya bitki çayı ara" value={query} onChange={event => setQuery(event.target.value)} />
      <button className="icon" aria-label="Sonuçları göster" disabled={!term}><ArrowRight aria-hidden="true" /></button>
    </form>
    <span className="label">{search ? 'Sonuçlar' : 'Önerilen ürünler'}</span>
    <div aria-live="polite" aria-busy={state === 'loading'}>
      {state === 'loading' && !results.length && <p className="py-6">Aranıyor…</p>}
      {state === 'error' && <p className="py-6">Arama şu anda yapılamadı. Lütfen tekrar deneyin.</p>}
      {state === 'ready' && !results.length && <p className="py-6">Bu isimde bir ürün bulamadık.</p>}
      {results.map(product => {
        const image = product.ana_gorsel_url || product.urun_gorselleri[0]?.gorsel_url
        const price = Number(product.urun_stoklari[0]?.fiyat)
        return <Link key={product.id} className="row hitRow" to={productPath(product)}>
          <span className="mini">{image ? <SiteImage variant="thumb" src={getImageUrl(image)} alt="" /> : <Flower size={20} />}</span>
          <span className="min-w-0 flex-1 break-words">{displayName(product.urun_adi)}{showPrice && price > 0 && <small>{formatPrice(price)}</small>}</span>
          <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      })}
      {state === 'ready' && search && results.length > 0 && <Link className="more justify-center" to={`/urunler?q=${encodeURIComponent(search)}`}>Tüm sonuçları gör<ArrowRight size={17} aria-hidden="true" /></Link>}
    </div>
  </>
}
