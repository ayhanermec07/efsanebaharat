import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { CalendarDays, Package, TrendingUp } from 'lucide-react'
import AccountShell, { AccountLoading } from '../components/AccountShell'
import { Empty } from '../components/Motif'
import { formatPrice } from '../lib/currency'

interface BayiData {
  id: string
  bayii_kodu: string
  bayi_adi: string
  yetkili_kisi: string
  email: string
}

interface SatisData {
  id: string
  satis_tarihi: string
  toplam_tutar: number
  urun_adedi: number
}

export default function BayiDashboard() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [bayi, setBayi] = useState<BayiData | null>(null)
  const [satislar, setSatislar] = useState<SatisData[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [stats, setStats] = useState({
    toplamSatis: 0,
    toplamUrun: 0,
    buAySatis: 0
  })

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

      const { data: satisData, error: satisError } = await supabase
        .from('bayi_satislari')
        .select('*')
        .eq('bayi_id', bayiData.id)
        .order('satis_tarihi', { ascending: false })
        .limit(10)

      if (satisError) throw satisError

      setSatislar(satisData || [])

      if (satisData && satisData.length > 0) {
        const toplamSatis = satisData.reduce((sum, s) => sum + Number(s.toplam_tutar), 0)
        const toplamUrun = satisData.reduce((sum, s) => sum + s.urun_adedi, 0)

        const buAyBaslangic = new Date()
        buAyBaslangic.setDate(1)
        buAyBaslangic.setHours(0, 0, 0, 0)

        const buAySatis = satisData
          .filter(s => new Date(s.satis_tarihi) >= buAyBaslangic)
          .reduce((sum, s) => sum + Number(s.toplam_tutar), 0)

        setStats({
          toplamSatis,
          toplamUrun,
          buAySatis
        })
      } else {
        setStats({
          toplamSatis: 0,
          toplamUrun: 0,
          buAySatis: 0
        })
      }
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
  if (!bayi) return null

  return <AccountShell title="Bayi satışlarım" label={`Bayi kodu: ${bayi.bayii_kodu}`} lead={bayi.bayi_adi}>
    <div className="stats">
      <div><TrendingUp size={22} aria-hidden="true" /><span><b>{formatPrice(stats.toplamSatis)}</b>Son 10 satışın toplamı</span></div>
      <div><CalendarDays size={22} aria-hidden="true" /><span><b>{formatPrice(stats.buAySatis)}</b>Bu ay (son 10 kayıtta)</span></div>
      <div><Package size={22} aria-hidden="true" /><span><b>{stats.toplamUrun} adet</b>Son 10 satışta ürün</span></div>
    </div>
    <h2 className="sub">Son satışlar</h2>
    {satislar.length === 0 ? <Empty title="Henüz satış kaydı yok"><p>Satışlarınız kaydedildiğinde burada görünür.</p></Empty>
      : <div className="tableBox" role="region" tabIndex={0} aria-label="Son satışlar"><table><thead><tr><th scope="col">Tarih</th><th scope="col">Ürün adedi</th><th scope="col">Toplam tutar</th></tr></thead>
        <tbody>{satislar.map(satis => <tr key={satis.id}>
          <td data-label="Tarih">{new Date(satis.satis_tarihi).toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', day: 'numeric' })}</td>
          <td data-label="Ürün adedi">{satis.urun_adedi} adet</td><td data-label="Toplam tutar"><b>{formatPrice(Number(satis.toplam_tutar))}</b></td>
        </tr>)}</tbody></table></div>}
    <div className="order"><b className="serif">İletişim bilgileri</b><p className="break-words">Yetkili: {bayi.yetkili_kisi}<br />E-posta: {bayi.email}</p></div>
  </AccountShell>
}
