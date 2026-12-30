import { paymentStatusLabel } from '../lib/payment-methods'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { customerDisplayName, namePart } from '../lib/customer-name'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { ArrowRight, Clock3, ExternalLink, Pencil, Truck, User as UserIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { loadCustomerOrders } from '../lib/account-orders'
import { formatPrice } from '../lib/currency'
import { roleName } from '../lib/role-name'
import AccountShell, { AccountLoading } from '../components/AccountShell'
import { Empty } from '../components/Motif'
import { CopyButton, Status, type StatusTone } from '../components/OrderStatus'
import { ProductPhoto } from '../components/ProductArt'
import { displayName } from '../lib/seo-paths.mjs'
import OrderDocument from '../components/OrderDocument'
import OrderReturn from '../components/OrderReturn'

export default function Hesabim() {
  const { user, musteriData, loading: authLoading, updateUser, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [siparisler, setSiparisler] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [isEditing, setIsEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    ad: '',
    soyad: '',
    telefon: '',
    adres: ''
  })

  const kargoFirmalari: { [key: string]: { label: string; url: string } } = {
    'aras': {
      label: 'Aras Kargo',
      url: 'https://kargotakip.araskargo.com.tr/mainpage.aspx?code='
    },
    'yurtici': {
      label: 'Yurtiçi Kargo',
      url: 'https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code='
    },
    'ptt': {
      label: 'PTT Kargo',
      url: 'https://gonderitakip.ptt.gov.tr/Track/Verify?q='
    },
    'ups': {
      label: 'UPS',
      url: 'https://www.ups.com/track?loc=tr_TR&tracknum='
    },
    'dhl': {
      label: 'DHL',
      url: 'https://www.dhl.com/tr-tr/home/tracking.html?tracking-id='
    },
    'mng': {
      label: 'MNG Kargo',
      url: 'https://www.mngkargo.com.tr/track/'
    },
    'kargo_turkiye': {
      label: 'Kargo Türkiye',
      url: 'https://www.kargoturkiye.net/kargo-sorgulama/'
    },
    'hepsijet': {
      label: 'HepsiJet',
      url: 'https://hepsijet.com/kargo-takip?code='
    },
    'surat': {
      label: 'Sürat Kargo',
      url: 'https://suratkargo.com.tr/KargoTakip/?kargotakipno='
    }
  }

  const loadSiparisler = useCallback(async () => {
    if (!musteriData?.id) {
      console.log('Müşteri ID bulunamadı:', musteriData)
      return
    }

    setLoading(true)

    try {
      setSiparisler(await loadCustomerOrders(supabase, musteriData.id))
    } catch (error) {
      console.error('Siparişler yüklenirken hata:', error)
      toast.error('Siparişler yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [musteriData])

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/giris')
    } else if (user && musteriData) {
      loadSiparisler()
    }
  }, [user, authLoading, musteriData, navigate, loadSiparisler])

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault()
    if (!formData.ad || !formData.soyad) {
      toast.error('Ad ve soyad zorunludur')
      return
    }
    setSaving(true)
    try {
      await updateUser(formData)
      setIsEditing(false)
      toast.success('Profil güncellendi')
    } catch (error) {
      console.error(error)
      toast.error('Güncelleme başarısız oldu')
    } finally {
      setSaving(false)
    }
  }

  // Müşteri kaydı olmayan hesapta (ör. yalnız yönetici) sipariş beklenmez, sayfa açılır.
  if (authLoading || !user || (musteriData && loading)) return <AccountLoading />

  return <AccountShell title="Hesabım">
    {musteriData?.aktif_durum === false && <div className="notice" role="status"><Clock3 size={18} aria-hidden="true" /><span><b>Başvurunuz onay bekliyor.</b> Yönetici müşteri türünüzü belirleyip hesabınızı onayladığında sipariş verebilirsiniz.</span></div>}
    <div className="order profile">
      <div className="orderHead"><div className="who"><span><UserIcon aria-hidden="true" /></span><div><b>{musteriData?.ad_soyad || customerDisplayName(musteriData) || 'Ad soyad girilmemiş'}</b><small>{user.email} · {isAdmin && !musteriData ? 'Yönetici' : roleName(musteriData?.musteri_tipi)}</small></div></div>
        {!isEditing && <button type="button" className="textBtn" aria-label="Profili düzenle" onClick={() => {
          setFormData({ ad: namePart(musteriData?.ad), soyad: namePart(musteriData?.soyad), telefon: musteriData?.telefon || '', adres: musteriData?.adres || '' })
          setIsEditing(true)
        }}><Pencil size={16} aria-hidden="true" />Düzenle</button>}</div>
      {isEditing ? <form className="form" onSubmit={saveProfile}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>Ad<input required autoComplete="given-name" value={formData.ad} onChange={event => setFormData({ ...formData, ad: event.target.value })} /></label>
          <label>Soyad<input required autoComplete="family-name" value={formData.soyad} onChange={event => setFormData({ ...formData, soyad: event.target.value })} /></label>
          <label>Telefon<input type="tel" autoComplete="tel" value={formData.telefon} onChange={event => setFormData({ ...formData, telefon: event.target.value })} /></label>
          <label className="sm:col-span-2">Teslimat adresi<textarea rows={3} autoComplete="street-address" value={formData.adres} onChange={event => setFormData({ ...formData, adres: event.target.value })} /></label>
        </div>
        <div className="flex flex-wrap gap-2"><button className="button" disabled={saving} aria-busy={saving}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button><button type="button" className="button ghost" onClick={() => setIsEditing(false)}>Vazgeç</button></div>
      </form> : <dl className="facts"><div><dt>Telefon</dt><dd>{musteriData?.telefon || 'Girilmemiş'}</dd></div><div><dt>Teslimat adresi</dt><dd>{musteriData?.adres || 'Girilmemiş'}</dd></div></dl>}
    </div>

    <h2 className="sub">Siparişlerim</h2>
    {siparisler.length === 0 ? <Empty title="Henüz siparişiniz yok"><p>Verdiğiniz siparişleri ve teslimat durumunu burada takip edebilirsiniz.</p><Link to="/urunler" className="button">Ürünleri keşfet<ArrowRight size={19} aria-hidden="true" /></Link></Empty>
      : siparisler.map(siparis => <Order key={siparis.id} siparis={siparis} firma={kargoFirmalari[siparis.kargo_firmasi]} />)}
  </AccountShell>
}

const KARGO: Record<string, [string, StatusTone]> = { hazirlaniyor: ['Hazırlanıyor', 'prep'], kargoda: ['Kargoya verildi', 'ship'], teslim_edildi: ['Teslim edildi', 'done'] }

function Order({ siparis, firma }: { siparis: any; firma?: { label: string; url: string } }) {
  const iptal = siparis.siparis_durumu === 'iptal_edildi'
  const havaleBekliyor = siparis.payment_method === 'havale' && siparis.odeme_durumu === 'bekliyor'
  const [durum, ton]: [string, StatusTone] = iptal ? ['İptal edildi', 'stop'] : havaleBekliyor ? ['Havale bekleniyor', 'wait'] : KARGO[siparis.kargo_durumu] || KARGO.hazirlaniyor
  return <article className="order">
    <div className="orderHead"><div><b className="break-all">{siparis.siparis_no}</b><small>{new Date(siparis.olusturma_tarihi).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}{siparis.payment_method === 'bakiye' && iptal && ' · Bakiyenize iade edildi'}{['havale', 'bakiye'].includes(siparis.payment_method) && !iptal && ` · ${paymentStatusLabel(siparis.payment_method, siparis.odeme_durumu)}`}</small></div><Status tone={ton}>{durum}</Status></div>
    <div className="orderLines">{siparis.siparis_urunleri?.map((item: any) => <div key={item.id}>
      <span className="mini"><ProductPhoto small src={item.gorsel_url} name={item.urun_adi || 'Ürün'} /></span>
      <span className="min-w-0 break-words">{displayName(item.urun_adi || '')} <small>{item.birim_turu} × {item.miktar}</small></span>
      <span>{formatPrice(item.toplam_fiyat == null ? null : Number(item.toplam_fiyat))}</span>
    </div>)}</div>
    {siparis.kargo_firmasi && siparis.kargo_takip_no && <div className="cargo"><Truck size={20} aria-hidden="true" />
      <span><b>{firma?.label || siparis.kargo_firmasi}</b>Takip no: {siparis.kargo_takip_no}{siparis.tahmini_teslimat_tarihi && ` · Tahmini teslimat ${new Date(siparis.tahmini_teslimat_tarihi).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}`}</span>
      <CopyButton text={siparis.kargo_takip_no} ariaLabel="Takip numarasını kopyala" />
      {firma && <a className="link" href={`${firma.url}${siparis.kargo_takip_no}`} target="_blank" rel="noopener noreferrer">Kargonu takip et <ExternalLink size={14} aria-hidden="true" /></a>}
    </div>}
    {havaleBekliyor && !iptal && <Link className="link inline-flex min-h-11 items-center" to={`/odeme-basarili?order_id=${encodeURIComponent(siparis.id)}`}>Havale bilgilerini görüntüle</Link>}
    <div className="orderFoot"><OrderDocument orderId={siparis.id} orderNumber={siparis.siparis_no} /><strong>{formatPrice(siparis.toplam_tutar == null ? null : Number(siparis.toplam_tutar))}</strong></div>
    <OrderReturn orderId={siparis.id} paymentMethod={siparis.payment_method} />
  </article>
}
