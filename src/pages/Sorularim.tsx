import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { Clock, Plus } from 'lucide-react'
import AccountShell, { AccountLoading } from '../components/AccountShell'
import { Empty } from '../components/Motif'
import { Status, type StatusTone } from '../components/OrderStatus'
import { displayName } from '../lib/seo-paths.mjs'
import toast from 'react-hot-toast'

interface Soru {
  id: string
  urun_id: string | null
  konu: string
  soru_metni: string
  cevap: string | null
  durum: 'beklemede' | 'cevaplandi' | 'kapatildi'
  olusturma_tarihi: string
  cevaplanma_tarihi: string | null
  urun_adi?: string
}

export default function Sorularim() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [sorular, setSorular] = useState<Soru[]>([])
  const [loading, setLoading] = useState(true)
  const [durumFilter, setDurumFilter] = useState<string>('hepsi')

  const loadSorular = useCallback(async () => {
    if (!user) return

    try {
      setLoading(true)

      const query = supabase
        .from('sorular')
        .select('*')
        .eq('kullanici_id', user.id)
        .order('olusturma_tarihi', { ascending: false })

      const { data, error } = await query

      if (error) throw error

      if (data && data.length > 0) {
        const urunIds = [...new Set(data.map(s => s.urun_id).filter(Boolean))]
        let urunler: any[] = []

        if (urunIds.length > 0) {
          const { data: urunData } = await supabase
            .from('urunler')
            .select('id, urun_adi')
            .in('id', urunIds)
          urunler = urunData || []
        }

        const sorularWithUrun = data.map(soru => ({
          ...soru,
          urun_adi: urunler.find(u => u.id === soru.urun_id)?.urun_adi
        }))

        setSorular(sorularWithUrun)
      } else {
        setSorular([])
      }
    } catch (error) {
      console.error('Sorular yüklenirken hata:', error)
      toast.error('Sorular yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!authLoading && !user) {
      toast.error('Bu sayfayı görüntülemek için giriş yapmalısınız')
      navigate('/giris', { state: { from: '/sorularim' } })
    }
  }, [user, authLoading, navigate])

  useEffect(() => {
    if (user) {
      loadSorular()
    }
  }, [user, loadSorular])

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleDateString('tr-TR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  if (authLoading) return <AccountLoading />
  if (!user) return null

  const shown = sorular.filter(soru => durumFilter === 'hepsi' || soru.durum === durumFilter)
  return <AccountShell title="Sorularım" lead="Gönderdiğiniz soruları ve yanıtlarını buradan takip edin." action={<Link className="button" to="/bize-ulasin"><Plus size={18} aria-hidden="true" />Yeni soru sor</Link>}>
    <div className="filters pills" role="group" aria-label="Soru durumu">{[['hepsi', 'Tümü'], ...Object.entries(DURUM).map(([id, [name]]) => [id, name])].map(([id, name]) =>
      <button key={id} type="button" aria-pressed={durumFilter === id} className={durumFilter === id ? 'on' : ''} onClick={() => setDurumFilter(id)}>{name} <small>{id === 'hepsi' ? sorular.length : sorular.filter(soru => soru.durum === id).length}</small></button>)}</div>
    {loading ? <p role="status">Yükleniyor…</p>
      : shown.length === 0 ? <Empty title={durumFilter === 'hepsi' ? 'Henüz soru sormadınız' : 'Bu durumda soru yok'}><p>Ürünler ve siparişiniz hakkında bize yazabilirsiniz.</p></Empty>
      : shown.map(soru => <article className="order" key={soru.id}>
        <div className="orderHead"><div><b className="serif">{soru.konu}</b><small>{formatDate(soru.olusturma_tarihi)}{soru.urun_adi && ` · ${displayName(soru.urun_adi)}`}</small></div><Status tone={DURUM[soru.durum]?.[1] || 'off'}>{DURUM[soru.durum]?.[0] || soru.durum}</Status></div>
        <p className="whitespace-pre-line break-words">{soru.soru_metni}</p>
        {soru.cevap ? <p className="answer whitespace-pre-line break-words"><b>Efsane Baharat</b>{soru.cevaplanma_tarihi && <small> · {formatDate(soru.cevaplanma_tarihi)}</small>}<br />{soru.cevap}</p>
          : soru.durum === 'beklemede' && <p className="waitNote"><Clock size={16} aria-hidden="true" />Sorunuz değerlendiriliyor. En kısa sürede yanıtlayacağız.</p>}
      </article>)}
  </AccountShell>
}

const DURUM: Record<string, [string, StatusTone]> = { beklemede: ['Beklemede', 'wait'], cevaplandi: ['Cevaplandı', 'done'], kapatildi: ['Kapatıldı', 'off'] }
