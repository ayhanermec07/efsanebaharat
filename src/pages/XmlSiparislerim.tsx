import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { FileText, Plus, RefreshCw } from 'lucide-react'
import AccountShell, { AccountLoading } from '../components/AccountShell'
import { Empty } from '../components/Motif'
import { Status, type StatusTone } from '../components/OrderStatus'
import { formatPrice } from '../lib/currency'
import { displayName } from '../lib/seo-paths.mjs'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { useXmlOrderOptions } from '../lib/xml-order'

interface Order {
  id: string; siparis_no: string; toplam_tutar: number; siparis_durumu: string; odeme_durumu: string; payment_method?: string | null; olusturma_tarihi: string; receiptUrl?: string | null; siparis_fis_adi?: string | null
  xml_platform?: string | null; xml_kargo_firmasi?: string | null; xml_barkod?: string | null; labelUrl?: string | null; xml_etiket_adi?: string | null; xml_ambalaj?: boolean; xml_ambalaj_ucreti?: number; xml_dropshipping_ucreti?: number; siparis_notu?: string | null
  items: Array<{ miktar: number; birim_turu: string; birim_adedi?: number; birim_adedi_turu?: string; toplam_fiyat: number; urunler?: { urun_adi?: string } | null }>
}
function status(order: Order): [string, StatusTone] {
  if (order.odeme_durumu === 'fis_kontrol_bekliyor') return [order.payment_method !== 'bakiye' && order.receiptUrl ? 'Fiş kontrolü bekliyor' : 'Onay bekliyor', 'wait']
  const values: Record<string, [string, StatusTone]> = { hazirlaniyor: ['Hazırlanıyor', 'prep'], kargoda: ['Kargoda', 'ship'], teslim_edildi: ['Teslim edildi', 'done'], iptal_edildi: ['İptal edildi', 'stop'], beklemede: ['Onay bekliyor', 'wait'] }
  return values[order.siparis_durumu] || [order.siparis_durumu || 'İşleniyor', 'off']
}

export default function XmlSiparislerim() {
  const navigate = useNavigate()
  const { user, musteriData, loading: authLoading } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const { options } = useXmlOrderOptions(Boolean(user && musteriData?.musteri_tipi === 'xml_musteri'))
  const optionLabel = (group: 'platforms' | 'carriers', id?: string | null) => (options?.[group] as Array<{ id: string; label: string }> | undefined)?.find((entry) => entry.id === id)?.label || id || ''
  useEffect(() => {
    if (!authLoading && (!user || musteriData?.musteri_tipi !== 'xml_musteri')) { navigate('/giris'); return }
    if (user && musteriData?.musteri_tipi === 'xml_musteri') void loadOrders()
  }, [authLoading, musteriData?.musteri_tipi, navigate, user])
  async function loadOrders() {
    try { setLoading(true); const { data, error } = await supabase.functions.invoke('xml-musteri-siparis', { body: { action: 'list' } }); if (error || data?.error) throw new Error(data?.error?.message || error?.message || 'Siparişler yüklenemedi'); setOrders(data.data || []) } catch (error: any) { console.error(error); toast.error(error.message || 'Siparişler yüklenemedi') } finally { setLoading(false) }
  }
  if (authLoading || (loading && !orders.length)) return <AccountLoading />

  return <AccountShell title="XML siparişlerim" lead="Gönderdiğiniz siparişleri ve işlem durumlarını buradan takip edin." action={<div className="flex flex-wrap gap-2">
    <button type="button" onClick={() => void loadOrders()} disabled={loading} aria-busy={loading} className="button ghost"><RefreshCw size={18} className={loading ? 'animate-spin' : ''} aria-hidden="true" />Yenile</button>
    <Link to="/xml-siparis" className="button"><Plus size={18} aria-hidden="true" />Yeni sipariş</Link></div>}>
    {orders.length === 0 ? <Empty title="Henüz sipariş yok"><p>İlk siparişinizi oluşturduktan sonra burada göreceksiniz.</p></Empty>
      : orders.map(order => { const [label, tone] = status(order); return <article key={order.id} className="order">
        <div className="orderHead"><div><b className="break-all">{order.siparis_no}</b><small>{new Date(order.olusturma_tarihi).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></div><Status tone={tone}>{label}</Status></div>
        {order.payment_method === 'bakiye' && <p>{order.siparis_durumu === 'iptal_edildi' ? 'Tutar bakiyenize iade edildi.' : order.odeme_durumu === 'fis_kontrol_bekliyor' ? 'Tutar bakiyenizden ayrıldı.' : 'Bakiyeden ödendi.'}</p>}
        <div className="orderLines plain">{order.items.map((item, index) => <div key={index}><span className="min-w-0 break-words">{displayName(item.urunler?.urun_adi || 'Ürün')} <small>{item.birim_adedi ? `${item.birim_adedi} ${item.birim_adedi_turu || item.birim_turu}` : item.birim_turu} × {item.miktar}</small></span><span>{formatPrice(Number(item.toplam_fiyat))}</span></div>)}</div>
        {order.xml_platform && <dl className="facts">
          <div><dt>Platform</dt><dd>{optionLabel('platforms', order.xml_platform)}</dd></div>
          <div><dt>Kargo</dt><dd>{optionLabel('carriers', order.xml_kargo_firmasi)}</dd></div>
          {order.xml_barkod && <div><dt>Barkod</dt><dd>{order.xml_barkod}</dd></div>}
          {order.xml_ambalaj && <div><dt>Koruyucu ambalaj</dt><dd>+{formatPrice(Number(order.xml_ambalaj_ucreti || 0))}</dd></div>}
          {Number(order.xml_dropshipping_ucreti || 0) > 0 && <div><dt>Dropshipping bedeli</dt><dd>+{formatPrice(Number(order.xml_dropshipping_ucreti))}</dd></div>}
          {order.siparis_notu && <div><dt>Not</dt><dd>{order.siparis_notu}</dd></div>}
        </dl>}
        <div className="orderFoot">
          {order.labelUrl && <a href={order.labelUrl} target="_blank" rel="noreferrer" className="textBtn"><FileText size={16} aria-hidden="true" />{order.xml_etiket_adi || 'Kargo etiketi'}</a>}
          {order.receiptUrl && <a href={order.receiptUrl} target="_blank" rel="noreferrer" className="textBtn"><FileText size={16} aria-hidden="true" />{order.siparis_fis_adi || 'Fişi aç'}</a>}
          <strong>{formatPrice(Number(order.toplam_tutar))}</strong></div>
      </article> })}
  </AccountShell>
}
