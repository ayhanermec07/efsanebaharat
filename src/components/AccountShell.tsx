import { useEffect, useRef, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { FileText, LayoutDashboard, LogOut, MessageCircle, Package, Plus, Store, TrendingUp, Wallet } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { roleName } from '../lib/role-name'

// Hesap, sorular, bayi ve XML sayfalarının ortak çerçevesi. Menü yalnız yönlendirir; yetki sayfaların kendi kontrolünde.
export default function AccountShell({ title, label, lead, action, children }: { title: string; label?: string; lead?: string; action?: ReactNode; children: ReactNode }) {
  const { musteriData, isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const bar = useRef<HTMLElement>(null)
  const type = musteriData?.musteri_tipi
  // Mobilde seçili sekme görünür başlar.
  useEffect(() => {
    const on = bar.current?.querySelector<HTMLElement>('.on')
    if (on && bar.current) bar.current.scrollLeft = on.offsetLeft - bar.current.offsetLeft - 12
  }, [pathname, type, isAdmin])
  const links = [
    { to: '/hesabim', name: 'Hesabım ve siparişler', icon: Package },
    { to: '/sorularim', name: 'Sorularım', icon: MessageCircle },
    ...(type === 'bayi' || type === 'xml_musteri' ? [{ to: '/bakiyem', name: 'Bakiyem', icon: Wallet }] : []),
    ...(type === 'bayi' ? [{ to: '/bayi-panel', name: 'Bayi paneli', icon: Store }, { to: '/bayi-dashboard', name: 'Bayi satışlarım', icon: TrendingUp }] : []),
    ...(type === 'xml_musteri' ? [{ to: '/xml-siparis', name: 'XML siparişi oluştur', icon: Plus }, { to: '/xml-siparislerim', name: 'XML siparişlerim', icon: FileText }] : []),
    ...(isAdmin ? [{ to: '/admin', name: 'Yönetim paneli', icon: LayoutDashboard }] : []),
  ]
  return <section className="wrap blockSpace account">
    <div className="pageHead"><div><span className="label">{label || (isAdmin ? 'Yönetici' : roleName(type))}</span><h1>{title}</h1>{lead && <p>{lead}</p>}</div>{action}</div>
    <div className="accountGrid">
      <nav ref={bar} className="tabs" aria-label="Hesap menüsü">
        {links.map(({ to, name, icon: Icon }) => <NavLink key={to} to={to} end className={({ isActive }) => isActive ? 'on' : ''}><Icon size={18} aria-hidden="true" />{name}</NavLink>)}
        <button type="button" onClick={async () => { await signOut(); navigate('/') }}><LogOut size={18} aria-hidden="true" />Çıkış yap</button>
      </nav>
      <div className="panel">{children}</div>
    </div>
  </section>
}

export function AccountLoading() {
  return <section className="wrap blockSpace" role="status" aria-label="Hesap yükleniyor"><div className="cardSkeleton"><b /><i style={{ aspectRatio: 'auto', height: 240 }} /></div></section>
}
