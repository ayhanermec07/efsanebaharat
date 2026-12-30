import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle, Clock3, RefreshCw } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import BankTransferDetails from '../components/BankTransferDetails'
import type { BankDetails } from '../lib/payment-methods'
import { formatPrice } from '../lib/currency'
import { supabase } from '../lib/supabase'
import OrderDocument from '../components/OrderDocument'
import { escapePaymentFrame } from '../lib/frame-escape'

type PaymentState = 'loading' | 'missing' | 'unauthenticated' | 'not_found' | 'transfer' | 'pending' | 'failed' | 'paid' | 'error'

export default function OdemeBasarili() {
  const { user, musteriData, loading: authLoading } = useAuth()
  const [searchParams] = useSearchParams()
  const orderId = searchParams.get('order_id')
  const [order, setOrder] = useState<{ bank_details: BankDetails; siparis_no: string; toplam_tutar: number; payment_method: string } | null>(null)
  const [state, setState] = useState<PaymentState>('loading')

  // PayTR sonucu iFrame içinde açar; sonuç sayfası tam pencerede gösterilir.
  useEffect(() => { escapePaymentFrame(window) }, [])

  const loadOrder = useCallback(async () => {
    if (!orderId) { setState('missing'); return }
    if (!user || !musteriData?.id) { setState('unauthenticated'); return }
    setState('loading')
    setOrder(null)
    const { data, error } = await supabase
      .from('siparisler')
      .select('odeme_durumu, stok_dusuldu, payment_method, bank_details, siparis_durumu, siparis_no, toplam_tutar')
      .eq('id', orderId)
      .eq('musteri_id', musteriData.id)
      .maybeSingle()
    if (error) { setState('error'); return }
    if (!data) { setState('not_found'); return }
    setOrder(data)
    if (data.siparis_durumu === 'iptal_edildi') { setState('failed'); return }
    if (data.odeme_durumu === 'odendi' && data.stok_dusuldu === true) { setState('paid'); return }
    if (data.odeme_durumu === 'basarisiz' || data.odeme_durumu === 'iptal') { setState('failed'); return }
    setState(data.payment_method === 'havale' ? 'transfer' : 'pending')
  }, [musteriData?.id, orderId, user])

  useEffect(() => {
    if (!authLoading) void loadOrder()
  }, [authLoading, loadOrder])

  const content = {
    transfer: { icon: Clock3, iconClass: 'wait', title: 'Siparişiniz alındı, havale bekleniyor', message: 'Aşağıdaki hesaba sipariş tutarını gönderin. Ödemeniz onaylanınca siparişiniz hazırlanacak.' },
    paid: { icon: CheckCircle, iconClass: 'ok', title: order?.payment_method === 'bakiye' ? 'Siparişiniz alındı' : 'Ödeme onaylandı', message: order?.payment_method === 'bakiye' ? `${formatPrice(order.toplam_tutar)} bakiyenizden düşüldü. Siparişiniz hazırlanacak.` : 'Siparişiniz başarıyla oluşturuldu. Ödemeniz onaylandı ve hazırlık süreci başlayacak.' },
    pending: { icon: Clock3, iconClass: 'wait', title: 'Ödeme onayı bekleniyor', message: 'Ödeme sağlayıcısından kesin sonuç bekleniyor. Sayfayı yenileyerek durumu tekrar kontrol edebilirsiniz.' },
    failed: { icon: AlertCircle, iconClass: '', title: 'Ödeme tamamlanmadı', message: 'Bu sipariş için başarılı bir ödeme onayı bulunmuyor. Sepetinizi kontrol edip tekrar deneyebilirsiniz.' },
    missing: { icon: AlertCircle, iconClass: 'wait', title: 'Sipariş doğrulanamadı', message: 'Dönüş bağlantısında sipariş bilgisi bulunmuyor.' },
    unauthenticated: { icon: AlertCircle, iconClass: 'wait', title: 'Giriş gerekli', message: 'Ödeme durumunu görmek için siparişi veren hesapla giriş yapmalısınız.' },
    not_found: { icon: AlertCircle, iconClass: 'wait', title: 'Sipariş bulunamadı', message: 'Bu hesap için eşleşen bir sipariş bulunamadı.' },
    error: { icon: AlertCircle, iconClass: '', title: 'Durum alınamadı', message: 'Ödeme durumunu şu anda doğrulayamadık. Lütfen tekrar deneyin.' },
  }[state === 'loading' ? 'pending' : state]
  const Icon = content.icon

  const waiting = authLoading || state === 'loading'

  return <section className="wrap blockSpace result text-center">
    <span className={`circle ${waiting ? 'wait' : content.iconClass}`}>{waiting ? <RefreshCw size={32} className="animate-spin" aria-hidden="true" /> : <Icon size={34} aria-hidden="true" />}</span>
    <h1>{waiting ? 'Ödeme durumu kontrol ediliyor' : content.title}</h1>
    <p role="status">{waiting ? 'Lütfen bekleyin.' : content.message}</p>
    {state === 'transfer' && order && <><p className="due">Sipariş <b>{order.siparis_no}</b> · Gönderilecek tutar <b>{formatPrice(order.toplam_tutar)}</b></p><BankTransferDetails details={order.bank_details} reference={order.siparis_no} /></>}
    {!waiting && <div className="mt-6 flex flex-wrap justify-center gap-3">
      {state === 'transfer' || state === 'pending' || state === 'error' ? <button type="button" onClick={() => void loadOrder()} className={`button ${state === 'transfer' ? 'ghost' : ''}`}><RefreshCw size={18} aria-hidden="true" />Durumu yenile</button> : null}
      {state === 'unauthenticated' ? <Link to="/giris?redirect=/hesabim" className="button">Giriş yap</Link> : null}
      {state === 'paid' || state === 'transfer' ? <Link to="/hesabim" className="button">Siparişlerimi görüntüle<ArrowRight size={19} aria-hidden="true" /></Link> : null}
      <Link to={state === 'failed' ? '/sepet' : '/urunler'} className={`button ${state === 'failed' ? '' : 'ghost'}`}>{state === 'failed' ? 'Sepete dön' : 'Alışverişe devam et'}</Link>
      {state === 'failed' && <Link to="/bize-ulasin" className="button ghost">Bize ulaşın</Link>}
    </div>}
    {!waiting && order && orderId && <div className="mt-4 flex justify-center"><OrderDocument orderId={orderId} orderNumber={order.siparis_no} /></div>}
  </section>
}
