import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { CalendarDays, Package, TrendingUp } from 'lucide-react'
import AccountShell, { AccountLoading } from '../components/AccountShell'
import { Empty } from '../components/Motif'
import { loadBayiSatislari, type BayiSatisOzeti } from '../lib/bayi-satis'
import { formatPrice } from '../lib/currency'

interface BayiData {
  id: string
  bayii_kodu: string
  bayi_adi: string
  yetkili_kisi: string
  email: string
}

export default function BayiDashboard() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [bayi, setBayi] = useState<BayiData | null>(null)
  const [ozet, setOzet] = useState<BayiSatisOzeti | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  const loadBayiData = useCallback(async () => {
    if (!user) {
      return
    }

    try {
      setLoading(true)
      setLoadError(false)

      const { data: bayiData, error: bayiError } = await supabase
        .from('bayiler')
        .select('*')
        .eq('kullanici_id', user.id)
        .maybeSingle()

      if (bayiError) throw bayiError

      if (!bayiData) {
        navigate('/bayi-panel')
        return
      }

      if (!bayiData.aktif) {
        navigate('/bayi-panel')
        return
      }

      setBayi(bayiData)

      setOzet(await loadBayiSatislari({ bayiId: bayiData.id, limit: 10 }))
    } catch (error: any) {
      console.error('Bayi verileri yükleme hatası:', error)
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [navigate, user])

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/giris')
      return
    }

    if (user) {
      loadBayiData()
    }
  }, [authLoading, loadBayiData, navigate, user])

  if (authLoading || loading) return <AccountLoading />
  if (loadError) return <AccountShell title="Bayi satışlarım"><Empty title="Bayi satışları yüklenemedi"><p role="alert">Bağlantıyı kontrol edip tekrar deneyin.</p><button type="button" onClick={() => void loadBayiData()} className="button">Tekrar dene</button></Empty></AccountShell>
  if (!bayi || !ozet) return null
  const { satislar } = ozet

  return <AccountShell title="Bayi satışlarım" label={`Bayi kodu: ${bayi.bayii_kodu}`} lead={bayi.bayi_adi}>
    <div className="stats">
      <div><TrendingUp size={22} aria-hidden="true" /><span><b>{formatPrice(Number(ozet.toplam_tutar))}</b>Toplam satış</span></div>
      <div><CalendarDays size={22} aria-hidden="true" /><span><b>{formatPrice(Number(ozet.bu_ay))}</b>Bu ay</span></div>
      <div><Package size={22} aria-hidden="true" /><span><b>{ozet.siparis_sayisi}</b>Ödenmiş sipariş</span></div>
    </div>
    <h2 className="sub">Son 10 satış</h2>
    {satislar.length === 0 ? <Empty title="Henüz satış kaydı yok"><p>Ödemesi tamamlanan siparişleriniz burada görünür.</p></Empty>
      : <div className="tableBox" role="region" tabIndex={0} aria-label="Son satışlar"><table><thead><tr><th scope="col">Tarih</th><th scope="col">Sipariş no</th><th scope="col">Ürün çeşidi</th><th scope="col">Toplam tutar</th></tr></thead>
        <tbody>{satislar.map(satis => <tr key={satis.siparis_id}>
          <td data-label="Tarih">{new Date(satis.satis_tarihi).toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', day: 'numeric' })}</td>
          <td data-label="Sipariş no">{satis.siparis_no}</td><td data-label="Ürün çeşidi">{satis.urun_cesidi}</td><td data-label="Toplam tutar"><b>{formatPrice(Number(satis.toplam_tutar))}</b></td>
        </tr>)}</tbody></table></div>}
    <div className="order"><b className="serif">İletişim bilgileri</b><p className="break-words">Yetkili: {bayi.yetkili_kisi}<br />E-posta: {bayi.email}</p></div>
  </AccountShell>
}
