import { useEffect, useRef, useState } from 'react'
import { Outlet, Link, useNavigate, useLocation, Navigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { SiteImage } from '../SiteImage'
import { supabase } from '../../lib/supabase'
import '../../styles/yonetim.css'
import {
  LayoutDashboard,
  Package, Star,
  FolderTree,
  Tag,
  ShoppingCart,
  Users,
  LogOut,
  Megaphone,
  MessageSquare,
  Truck,
  Store,
  BarChart3,
  Percent,
  ExternalLink,
  Settings,
  FileCode,
  KeyRound,
  Boxes,
  AlertTriangle,
  BookOpen,
  GalleryHorizontal,
  Menu,
  Wallet,
  X
} from 'lucide-react'

export default function AdminLayout() {
  const { user, isAdmin, loading, signOut } = useAuth()
  const { logo, siteInfo } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [bekleyenBakiye, setBekleyenBakiye] = useState(0)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const sidebarRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!loading && (!user || !isAdmin)) {
      navigate('/giris', { replace: true })
    }
  }, [user, isAdmin, loading, navigate])

  // Sayfa değiştiğinde sidebar'ı kapat (mobilde)
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  // Sayfa değiştikçe tazelenen bekleyen bakiye talebi sayısı.
  useEffect(() => {
    if (!isAdmin) return
    let active = true
    void supabase.from('bakiye_talepleri').select('id', { count: 'exact', head: true }).eq('durum', 'bekliyor')
      .then(({ count }) => { if (active) setBekleyenBakiye(count || 0) })
    return () => { active = false }
  }, [isAdmin, location.pathname, location.search])

  useEffect(() => {
    if (!sidebarOpen) return
    const menuButton = menuButtonRef.current
    closeButtonRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false)
        return
      }
      if (event.key !== 'Tab') return
      const items = sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
      if (!items?.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      menuButton?.focus()
    }
  }, [sidebarOpen])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!isAdmin) {
    return <Navigate to="/giris" replace />
  }

  const menuGroups = [
    { label: 'Genel', items: [
      { path: '/admin', icon: LayoutDashboard, label: 'Genel bakış' }
    ] },
    { label: 'Katalog', items: [
      { path: '/admin/urunler', icon: Package, label: 'Ürünler' },
      { path: '/admin/kategoriler', icon: FolderTree, label: 'Kategoriler' },
      { path: '/admin/markalar', icon: Tag, label: 'Markalar' },
      { path: '/admin/asorti-stok', icon: Boxes, label: 'Asorti Stok' },
      { path: '/admin/stok-azalan', icon: AlertTriangle, label: 'Azalan Stok' },
      { path: '/admin/kampanyalar', icon: Megaphone, label: 'Kampanyalar' },
      { path: '/admin/vitrin', icon: GalleryHorizontal, label: 'Ana Sayfa Banner' },
      { path: '/admin/onerilen-urunler', icon: Star, label: 'Önerilen Ürünler' },
      { path: '/admin/tarifler', icon: BookOpen, label: 'Tarifler' }
    ] },
    { label: 'Sipariş', items: [
      { path: '/admin/siparisler', icon: ShoppingCart, label: 'Siparişler' },
      { path: '/admin/kargo', icon: Truck, label: 'Kargo' },
      { path: '/admin/bayi-satislari', icon: BarChart3, label: 'Bayi Satışları' }
    ] },
    { label: 'Müşteri', items: [
      { path: '/admin/musteriler', icon: Users, label: 'Müşteriler' },
      { path: '/admin/bayiler', icon: Store, label: 'Bayiler' },
      { path: '/admin/bakiye', icon: Wallet, label: 'Bakiye' },
      { path: '/admin/iskonto', icon: Percent, label: 'İskonto Grupları' },
      { path: '/admin/sorular', icon: MessageSquare, label: 'Sorular' }
    ] },
    { label: 'Ayarlar', items: [
      { path: '/admin/ayarlar', icon: Settings, label: 'Site Ayarları' },
      { path: '/admin/xml-yonetim', icon: FileCode, label: 'XML Yönetimi' },
      { path: '/admin/muhasebe-api', icon: KeyRound, label: 'Muhasebe API' }
    ] }
  ]

  return (
    <div className="anadolu-ui anadolu-admin adm">
      <div className="admBar">
        <SiteImage variant="thumb" loading="eager" src={logo.url ?? undefined} alt={siteInfo.siteName} sizes="126px" /><b>Yönetim paneli</b>
        <button ref={menuButtonRef} type="button" onClick={() => setSidebarOpen(true)} className="icon" aria-label="Yönetim menüsünü aç" aria-controls="admin-sidebar" aria-expanded={sidebarOpen}><Menu aria-hidden="true" /></button>
      </div>
      {sidebarOpen && <div className="admShade" onClick={() => setSidebarOpen(false)} />}

      <div ref={sidebarRef} id="admin-sidebar" role={sidebarOpen ? 'dialog' : undefined} aria-modal={sidebarOpen ? 'true' : undefined} aria-label={sidebarOpen ? 'Yönetim menüsü' : undefined} className={`admSide ${sidebarOpen ? 'open' : ''}`}>
        <div className="admBrand">
          <Link to="/admin" aria-label="Yönetim paneli ana sayfası"><SiteImage variant="thumb" loading="eager" src={logo.url ?? undefined} alt={siteInfo.siteName} sizes="126px" /></Link>
          <button ref={closeButtonRef} type="button" onClick={() => setSidebarOpen(false)} className="icon" aria-label="Yönetim menüsünü kapat"><X aria-hidden="true" /></button>
        </div>
        <nav aria-label="Yönetim menüsü">
          {menuGroups.map(group => <div key={group.label}><span>{group.label}</span>
            {group.items.map(item => {
              const Icon = item.icon
              const isActive = location.pathname === item.path || (item.path !== '/admin' && location.pathname.startsWith(`${item.path}/`))
              return <Link key={item.path} to={item.path} aria-current={isActive ? 'page' : undefined} className={isActive ? 'on' : ''}><Icon size={18} aria-hidden="true" />{item.label}{item.path === '/admin/bakiye' && bekleyenBakiye > 0 && <em aria-label={`${bekleyenBakiye} bekleyen talep`}>{bekleyenBakiye}</em>}</Link>
            })}
          </div>)}
          <div className="toShop">
            {/* Site yeni sekmede açılır. */}
            <a href="/" target="_blank" rel="noopener noreferrer"><ExternalLink size={18} aria-hidden="true" />Siteyi gör</a>
            <button type="button" onClick={() => { signOut(); navigate('/') }}><LogOut size={18} aria-hidden="true" />Çıkış yap</button>
          </div>
        </nav>
      </div>

      <main className="admMain"><Outlet /></main>
    </div>
  )
}
