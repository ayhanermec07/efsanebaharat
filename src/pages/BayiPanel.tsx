import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Package, ShoppingBag, TrendingUp } from 'lucide-react'
import AccountShell, { AccountLoading } from '../components/AccountShell'
import { Empty, Motif } from '../components/Motif'
import type { MotifName } from '../lib/motif-sizes'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'

type DealerState = 'loading' | 'active' | 'inactive' | 'missing' | 'error'

export default function BayiPanel() {
  const { user, musteriData, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [state, setState] = useState<DealerState>('loading')
  const [dealerName, setDealerName] = useState('')

  const loadDealer = useCallback(async () => {
    if (!user?.id) return
    setState('loading')
    const { data, error } = await supabase
      .from('bayiler')
      .select('bayi_adi, aktif')
      .eq('kullanici_id', user.id)
      .maybeSingle()
    if (error) { setState('error'); return }
    if (!data) { setState('missing'); return }
    setDealerName(data.bayi_adi || '')
    setState(data.aktif ? 'active' : 'inactive')
  }, [user?.id])

  useEffect(() => {
    if (authLoading) return
    if (!user || musteriData?.musteri_tipi !== 'bayi') {
      navigate('/giris')
      return
    }
    void loadDealer()
  }, [authLoading, user, musteriData?.musteri_tipi, navigate, loadDealer])

  if (authLoading || state === 'loading') {
    return <AccountLoading />
  }
  if (!user || musteriData?.musteri_tipi !== 'bayi') return null

  if (state !== 'active') {
    const message = state === 'inactive'
      ? 'Bayi hesabınız henüz aktif değil.'
      : state === 'missing'
        ? 'Bu hesaba bağlı bayi kaydı bulunamadı.'
        : 'Bayi hesabı şu anda doğrulanamadı.'
    return <AccountShell title="Bayi paneli"><Empty title="Bayi paneli açılamadı"><p role="alert">{message}</p>
      <div className="flex flex-wrap justify-center gap-3">{state === 'error' && <button type="button" onClick={() => void loadDealer()} className="button">Tekrar dene</button>}<Link to="/hesabim" className="button ghost">Hesabıma git</Link></div>
    </Empty></AccountShell>
  }

  return <AccountShell title={dealerName || 'Bayi paneli'} label="Bayi hesabı aktif" lead="Kesin fiyat ve stok, sipariş sırasında doğrulanır.">
    <div className="grid gap-4 sm:grid-cols-2">{CARDS.map(({ to, title, text, icon: Icon, motif }) => <Link className="tile" to={to} key={to}>
      <Motif name={motif} /><Icon size={28} aria-hidden="true" /><h2>{title}</h2><p>{text}</p><ArrowUpRight aria-hidden="true" /></Link>)}</div>
  </AccountShell>
}

const CARDS: Array<{ to: string; title: string; text: string; icon: typeof Package; motif: MotifName }> = [
  { to: '/urunler', title: 'Ürünleri incele', text: 'Satış seçeneklerini görün ve sepete ekleyin.', icon: ShoppingBag, motif: 'color-upper' },
  { to: '/hesabim', title: 'Siparişlerim', text: 'Sipariş geçmişi ve teslimat bilgileri.', icon: Package, motif: 'oil-upper' },
  { to: '/bayi-dashboard', title: 'Satış özeti', text: 'Son satış kayıtlarınız ve toplamları.', icon: TrendingUp, motif: 'delight-upper' },
]
