import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { AlertCircle, ArrowRight, ChevronDown, CreditCard, Landmark, Minus, Plus, RotateCcw, ShieldCheck, ShoppingBag, Trash2, Truck, Wallet } from 'lucide-react'
import IconButton from '../components/IconButton'
import { Empty, Motif } from '../components/Motif'
import { ProductPhoto } from '../components/ProductArt'
import { availablePaymentMethods, checkoutStorageKey, PAYMENT_METHOD_LABELS, type PaymentMethod, type PaymentSettings } from '../lib/payment-methods'
import BankTransferDetails from '../components/BankTransferDetails'
import SellerInformation from '../components/SellerInformation'
import { usesConsumerCheckout } from '../lib/business-info'
import KampanyaUygula from '../components/KampanyaUygula'
import { kampanyaSonucu, type Kampanya } from '../lib/campaign-discount'
import { useAuth } from '../contexts/AuthContext'
import { useSepet } from '../contexts/SepetContext'
import { CHECKOUT_TERMINAL_CODES, cartVersion, nextCheckoutAttempt, type CheckoutAttempt } from '../lib/cart-commands'
import { formatPrice } from '../lib/currency'
import { useBakiye } from '../lib/bakiye'
import { supabase } from '../lib/supabase'
import { akilliBirimGoster } from '../utils/birimDonusturucu'
import CheckoutReviewPanel from '../components/CheckoutReview'
import type { CheckoutReview } from '../lib/commerce'
import { canSeePrices } from '../lib/price-visibility'
import PriceLocked from '../components/PriceLocked'
import { displayName } from '../lib/seo-paths.mjs'
import { estimateShipping, freeShippingLabel, useShippingInfo } from '../lib/shipping'

const IN_PROGRESS_RETRIES = 5

type PaymentResponse = {
  review_id?: string
  expires_at?: string
  snapshot?: CheckoutReview['snapshot']
  action?: string
  token?: string
  siparis_id?: string
  error?: { code?: string; message?: string; retryable?: boolean; siparis_id?: string }
}

function readStoredAttempt(method: PaymentMethod): CheckoutAttempt | null {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(checkoutStorageKey(method)) || 'null')
    return parsed && typeof parsed.key === 'string' ? parsed : null
  } catch {
    return null
  }
}

function storeAttempt(attempt: CheckoutAttempt | null, method: PaymentMethod) {
  try {
    if (attempt) window.sessionStorage.setItem(checkoutStorageKey(method), JSON.stringify(attempt))
    else window.sessionStorage.removeItem(checkoutStorageKey(method))
  } catch {
    // Depolama kapalıysa anahtar yalnız bellekte tutulur.
  }
}

async function invokePayment(attempt: CheckoutAttempt, paymentMethod: PaymentMethod, review?: CheckoutReview, preview=false): Promise<PaymentResponse> {
  const { data, error } = await supabase.functions.invoke('paytr-payment', {
    body: { paymentMethod, idempotencyKey: attempt.key, cartVersion: attempt.cartVersion, kampanyaKodu: attempt.kampanyaKodu || null, ...(preview?{phase:'preview'}:{reviewId:review?.review_id,reviewAccepted:Boolean(review)}) },
  })
  if (!error) return (data || {}) as PaymentResponse
  const context = (error as { context?: Response }).context
  if (context && typeof context.json === 'function') {
    try {
      return (await context.json()) as PaymentResponse
    } catch {
      // Gövde okunamadıysa ağ hatası gibi ele alınır.
    }
  }
  return { error: { code: 'NETWORK_ERROR', message: 'Bağlantı hatası: ödeme başlatılamadı, tekrar deneyin', retryable: true } }
}

function QuantityInput({ value, min, disabled, onCommit }: { value: number; min: number; disabled: boolean; onCommit: (next: number) => Promise<{ ok: boolean }> }) {
  const [draft, setDraft] = useState(String(value))
  const latestValue = useRef(value)
  useEffect(() => {
    latestValue.current = value
    setDraft(String(value))
  }, [value])
  const commit = async () => {
    const next = Number(draft.replace(',', '.'))
    if (draft.trim() === '' || Number.isNaN(next) || next === value) {
      setDraft(String(value))
      return
    }
    const result = await onCommit(next)
    // Başarısız komutta taslak, sunucudan gelen son miktara döner.
    if (!result.ok) setDraft(String(latestValue.current))
  }
  return (
    <input
      inputMode="decimal"
      data-min={min}
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { void commit() }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onFocus={(e) => e.target.select()}
      aria-label="Miktar"
    />
  )
}

export default function Sepet() {
  const { sepetItems, sepettenCikar, miktarGuncelle, toplamTutar, sepetiTemizle, sepetiYenile, sepetHatasi, bekleyenStoklar } = useSepet()
  const { user, isAdmin, musteriData } = useAuth()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [showPaymentIframe, setShowPaymentIframe] = useState(false)
  const [paymentToken, setPaymentToken] = useState('')
  const [uygulananKampanya, setUygulananKampanya] = useState<Kampanya | null>(null)
  // Sepet her değiştiğinde yeniden hesaplanır; koşul bozulursa kod da gönderilmez.
  const kampanyaIndirimi = uygulananKampanya ? kampanyaSonucu(uygulananKampanya, sepetItems).indirim : 0
  const checkoutAttempt = useRef<CheckoutAttempt | null>(null)
  const [review,setReview]=useState<CheckoutReview|null>(null)
  const [reviewAccepted,setReviewAccepted]=useState(false)

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('havale')
  const recoveredAttempts = useRef(new Set<string>())
  useEffect(() => {
    if (!user) return
    const attempt = readStoredAttempt(paymentMethod)
    if (!attempt || recoveredAttempts.current.has(attempt.key)) return
    recoveredAttempts.current.add(attempt.key)
    // A committed order can clear the cart before its HTTP response arrives.
    // Replay the stored key on reload; the server rejects any new unreviewed order.
    void invokePayment(attempt, paymentMethod).then(response => {
      if (response.action === 'order_created' && response.siparis_id) {
        storeAttempt(null, paymentMethod)
        navigate(`/odeme-basarili?order_id=${encodeURIComponent(response.siparis_id)}`)
      }
    })
  }, [user, paymentMethod, navigate])
  useEffect(()=>{setReview(null);setReviewAccepted(false)},[sepetItems,paymentMethod,uygulananKampanya])
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings | null>(null)
  const [settingsError, setSettingsError] = useState(false)
  useEffect(() => {
    let active = true
    void supabase.from('checkout_payment_settings').select('*').single().then(({ data, error }) => {
      if (!active) return
      setSettingsError(Boolean(error))
      if (data) { setPaymentSettings(data); setPaymentMethod(availablePaymentMethods(data)[0] || 'havale') }
    })
    return () => { active = false }
  }, [])
  const bakiye = useBakiye()
  // XML müşterisi siparişini XML sipariş ekranından verir; sepette bakiye yalnız bayiye açıktır.
  const methods: PaymentMethod[] = [...(bakiye.hedef === 'bayi' ? ['bakiye' as const] : []), ...(paymentSettings ? availablePaymentMethods(paymentSettings) : [])]
  const indirimliToplam = Math.max(0, toplamTutar - kampanyaIndirimi)
  const shipping = useShippingInfo()
  const tahminiKargo = estimateShipping(shipping, indirimliToplam)
  const ucretsizKargoKalan = shipping?.freeThreshold && tahminiKargo ? Math.max(0, Math.ceil(shipping.freeThreshold - indirimliToplam)) : 0
  const sepetMesgul = bekleyenStoklar.size > 0
  // Yalnız yol gösterir; tutar ve bakiye sipariş anında sunucuda denetlenir.
  const eksikBakiye = paymentMethod === 'bakiye' ? Math.max(0, Math.round((indirimliToplam + (tahminiKargo || 0) - bakiye.toplam) * 100) / 100) : 0

  // Sepet yenilenince satış dışı satır listede de işaretlenir.
  async function satisDisiUyar(message?: string) {
    toast.error(message || 'Sepetinizdeki bir ürün artık satışta değil.', { id: 'sepet-satis-disi', duration: 10000 })
    await sepetiYenile()
  }

  async function handleOdemeYap() {
    if (!user || !musteriData) {
      toast.error('Ödeme yapmak için giriş yapmalısınız')
      navigate('/giris?redirect=/sepet')
      return
    }

    if (musteriData.aktif_durum === false) {
      toast.error('Hesabınız yönetici onayı bekliyor')
      return
    }

    if (sepetItems.length === 0) {
      toast.error('Sepetiniz boş')
      return
    }

    if (sepetMesgul) {
      toast.error('Sepet güncelleniyor, lütfen bekleyin')
      return
    }

    if (!methods.includes(paymentMethod)) { toast.error('Ödeme yöntemi şu anda kullanılamıyor'); return }
    setLoading(true)
    try {
      // Aynı sepet sürümü + kampanya için anahtar bir kez üretilir ve her
      // yeniden denemede (cevap kaybı, iframe kapatma) aynı anahtar gönderilir.
      const version = await cartVersion(sepetItems)
      const attempt = nextCheckoutAttempt(
        checkoutAttempt.current || readStoredAttempt(paymentMethod),
        version,
        kampanyaIndirimi > 0 ? String(uygulananKampanya?.kod || '') : '',
        () => crypto.randomUUID(),
      )
      checkoutAttempt.current = attempt
      storeAttempt(attempt, paymentMethod)

      if (!review) {
        const response=await invokePayment(attempt,paymentMethod,undefined,true)
        if(response.review_id&&response.expires_at&&response.snapshot){setReview({review_id:response.review_id,expires_at:response.expires_at,snapshot:response.snapshot});setReviewAccepted(false);return}
        if (response.error?.code === 'PRODUCT_UNAVAILABLE') { await satisDisiUyar(response.error.message); return }
        if (response.error?.code === 'CAMPAIGN_CODE_USED') setUygulananKampanya(null)
        toast.error(response.error?.message||'Sipariş bilgileri alınamadı. Lütfen tekrar deneyin.');return
      }
      if(!reviewAccepted){toast.error('Sipariş bilgilerini okuyup teyit edin.');return}
      let response = await invokePayment(attempt, paymentMethod,review)
      for (let retry = 0; retry < IN_PROGRESS_RETRIES && response.error?.code === 'CHECKOUT_IN_PROGRESS'; retry++) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500))
        response = await invokePayment(attempt, paymentMethod,review)
      }

      if (response.action === 'order_created' && response.siparis_id) {
        checkoutAttempt.current = null
        storeAttempt(null, paymentMethod)
        await sepetiYenile()
        navigate(`/odeme-basarili?order_id=${encodeURIComponent(response.siparis_id)}`)
        return
      }
      if (response.token) {
        setPaymentToken(response.token)
        setShowPaymentIframe(true)
        return
      }

      const code = response.error?.code || ''
      if(['CHECKOUT_REVIEW_CHANGED','CHECKOUT_REVIEW_EXPIRED','CHECKOUT_REVIEW_REQUIRED'].includes(code)){setReview(null);setReviewAccepted(false)}
      if (CHECKOUT_TERMINAL_CODES.has(code)) {
        checkoutAttempt.current = null
        storeAttempt(null, paymentMethod)
      }
      if (code === 'CART_VERSION_MISMATCH') await sepetiYenile()
      if (code === 'PRODUCT_UNAVAILABLE') {
        setReview(null)
        setReviewAccepted(false)
        await satisDisiUyar(response.error?.message)
        return
      }
      if (code === 'CAMPAIGN_CODE_USED') setUygulananKampanya(null)
      if (code === 'BAKIYE_YETERSIZ') { setReview(null); setReviewAccepted(false); await bakiye.yenile() }
      if (code === 'DELIVERY_CONTACT_REQUIRED') {
        toast.error('Ödemeden önce hesabınızda ad soyad, teslimat adresi ve telefon numarası girin.')
        navigate('/hesabim')
        return
      }
      if (code === 'ORDER_ALREADY_FINALIZED' && response.error?.siparis_id) {
        navigate(`/odeme-basarili?order_id=${encodeURIComponent(response.error.siparis_id)}`)
        return
      }
      toast.error(code === 'CHECKOUT_IN_PROGRESS'
        ? 'Ödeme oturumu hâlâ hazırlanıyor. Birkaç saniye sonra tekrar deneyin.'
        : response.error?.message || 'Ödeme başlatılamadı')
    } catch (error: any) {
      console.error('Ödeme başlatma hatası:', error)
      toast.error('Ödeme başlatılamadı, tekrar deneyin')
    } finally {
      setLoading(false)
    }
  }

  if (showPaymentIframe && paymentToken) {
    return <section className="wrap blockSpace">
      <div className="pageHead"><div><h1>Güvenli ödeme</h1><p>PayTR ödeme ekranı aşağıda açıldı. Bu ekranı kapatmak ödeme girişimini iptal etmez; kesin sonuç ödeme sağlayıcısının bildirimiyle belirlenir.</p></div>
        <button type="button" className="button ghost" onClick={() => { setShowPaymentIframe(false); setPaymentToken('') }}>Ödeme ekranını kapat</button></div>
      <div className="payFrame">
        <iframe src={`https://www.paytr.com/odeme/guvenli/${paymentToken}`} id="paytriframe" title="PayTR Ödeme" frameBorder="0" scrolling="auto" />
      </div>
    </section>
  }

  if (!canSeePrices({ isAdmin, musteriTipi: musteriData?.musteri_tipi })) {
    return <section className="wrap blockSpace"><div className="pageHead"><h1>Sepetim</h1></div><div className="mt-6 max-w-xl"><PriceLocked /></div></section>
  }

  if (sepetItems.length === 0) {
    return <section className="wrap blockSpace">
      {sepetHatasi && <CartError message={sepetHatasi} onRetry={() => { void sepetiYenile() }} />}
      <div className="lost"><Empty page icon={<Motif name="pouch" />} title="Sepetiniz henüz boş"><p>Sofranıza yakışacak lezzetleri keşfetmeye ne dersiniz?</p><Link to="/urunler" className="button">Ürünleri keşfet<ArrowRight size={19} aria-hidden="true" /></Link></Empty></div>
    </section>
  }

  return <section className="wrap blockSpace cartPage">
    <div className="pageHead"><div><h1>Sepetim</h1><p>Ürünlerinizi kontrol edin, varsa kampanyanızı seçin ve siparişinizi tamamlayın.</p></div>
      <button type="button" className="textBtn danger" onClick={() => { if (window.confirm('Sepetinizdeki tüm ürünler kaldırılsın mı?')) void sepetiTemizle() }} disabled={sepetMesgul}><Trash2 size={16} aria-hidden="true" />Sepeti temizle</button></div>
    {sepetHatasi && <CartError message={sepetHatasi} onRetry={() => { void sepetiYenile() }} />}
    <div className="cartGrid">
      <div className="min-w-0">
        {shipping?.freeThreshold && tahminiKargo != null && <div className="freeShip"><Truck size={19} aria-hidden="true" />
          <span>{ucretsizKargoKalan > 0 ? <><strong>{formatPrice(ucretsizKargoKalan)}</strong> daha ekleyin, kargo ücretsiz olsun.</> : <><strong>{freeShippingLabel(shipping.freeThreshold)}</strong> alışverişinizde kargo ücretsiz.</>}</span>
          <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, indirimliToplam / shipping.freeThreshold * 100)}%` }} /></div></div>}
        {sepetItems.map(item => {
          const minMiktar = item.min_siparis_miktari || 1
          const stokId = item.stok_varyant_id
          const bekliyor = bekleyenStoklar.has(stokId) || bekleyenStoklar.has('*')
          // Pasif ürünün adı müşteriye okunamaz (RLS); adsız satır satış dışı demektir.
          const satisDisi = !item.urun_adi
          const ad = satisDisi ? 'Bu ürün artık satışta değil' : displayName(item.urun_adi)
          return <article key={stokId} aria-busy={bekliyor} className="cartLine">
            <span className="thumb"><ProductPhoto small src={item.gorsel_url} name={ad} /></span>
            <div className="lineInfo">
              <h2>{satisDisi ? ad : <Link to={`/urun/${item.urun_id}`}>{ad}</Link>}</h2>
              {satisDisi && <p className="error">Siparişe devam etmek için sepetten çıkarın.</p>}
              <small>{akilliBirimGoster(item.birim_adedi || 1, item.birim_adedi_turu || item.birim_turu)} · {formatPrice(item.birim_fiyat)}</small>
            </div>
            <div className="qty" role="group" aria-label={`${ad} miktarı`}>
              <IconButton label="Miktarı azalt" disabled={bekliyor || satisDisi || item.miktar <= minMiktar} onClick={() => { void miktarGuncelle(stokId, Math.max(minMiktar, item.miktar - 1)) }}><Minus size={16} aria-hidden="true" /></IconButton>
              <QuantityInput value={item.miktar} min={minMiktar} disabled={bekliyor || satisDisi} onCommit={next => miktarGuncelle(stokId, next)} />
              <IconButton label="Miktarı artır" disabled={bekliyor || satisDisi} onClick={() => { void miktarGuncelle(stokId, item.miktar + 1) }}><Plus size={16} aria-hidden="true" /></IconButton>
            </div>
            <strong className="lineTotal">{formatPrice(item.birim_fiyat * item.miktar)}</strong>
            <IconButton label="Sepetten çıkar" className="lineRemove" disabled={bekliyor} onClick={() => { void sepettenCikar(stokId) }}><Trash2 size={18} aria-hidden="true" /></IconButton>
          </article>
        })}
        <Link to="/urunler" className="more mt-3">Alışverişe devam et<ArrowRight size={17} aria-hidden="true" /></Link>
      </div>

      <aside className="summary sand">
        <h2>Sipariş özeti</h2>
        <dl>
          <div><dt>Ürünler toplamı</dt><dd>{formatPrice(toplamTutar)}</dd></div>
          {kampanyaIndirimi > 0 && <div className="green"><dt>Kampanya indirimi</dt><dd>−{formatPrice(kampanyaIndirimi)}</dd></div>}
          {tahminiKargo != null && <div><dt>Kargo</dt><dd>{tahminiKargo === 0 ? 'Ücretsiz' : formatPrice(tahminiKargo)}</dd></div>}
          <div className="total"><dt>Toplam</dt><dd>{formatPrice(indirimliToplam + (tahminiKargo || 0))}</dd></div>
        </dl>
        <p className="vat">KDV dahil{tahminiKargo != null ? ', kargo dahil' : ''}</p>

        {user && <KampanyaUygula satirlar={sepetItems} kampanya={uygulananKampanya} onKampanyaSec={setUygulananKampanya} />}

        <fieldset className="payChoice form">
          <legend>Ödeme yöntemi</legend>
          <div className="choices">{methods.map(method => <label key={method} className={`choice ${paymentMethod === method ? 'on' : ''}`}>
            <input type="radio" name="paymentMethod" value={method} checked={paymentMethod === method} disabled={loading} onChange={() => { setPaymentMethod(method); checkoutAttempt.current = null }} />
            {method === 'havale' ? <Landmark size={20} aria-hidden="true" /> : method === 'bakiye' ? <Wallet size={20} aria-hidden="true" /> : <CreditCard size={20} aria-hidden="true" />}<span><b>{PAYMENT_METHOD_LABELS[method]}</b>{method === 'bakiye' && <small>Bakiyeniz: {formatPrice(bakiye.toplam)}</small>}</span>
          </label>)}</div>
          {!methods.length && <p role="status" className="hint">{settingsError ? 'Ödeme bilgileri alınamadı. Sayfayı yenileyin.' : paymentSettings ? 'Şu anda açık bir ödeme yöntemi bulunmuyor.' : 'Ödeme bilgileri yükleniyor…'}</p>}
          {eksikBakiye > 0 && methods.includes('bakiye') && <p role="status" className="hint">Bakiyeniz bu sipariş için <b>{formatPrice(eksikBakiye)}</b> eksik. Sipariş tutarının tamamı bakiyeden ödenir. <Link to="/bakiyem" className="link">Bakiye yükle</Link></p>}
          {paymentMethod === 'havale' && methods.includes('havale') && paymentSettings && <BankTransferDetails details={paymentSettings} />}
        </fieldset>
        {usesConsumerCheckout(musteriData?.musteri_tipi) && <details data-testid="consumer-checkout-information" className="doc">
          <summary>Satıcı ve tüketici bilgileri<ChevronDown size={18} aria-hidden="true" /></summary>
          <div className="docBody"><SellerInformation />
            <Link to="/on-bilgilendirme" className="link">Ön Bilgilendirme Formu</Link>
            <Link to="/mesafeli-satis-sozlesmesi" className="link">Mesafeli Satış Sözleşmesi</Link>
            <Link to="/iade-iptal-cayma" className="link">İade / İptal / Cayma Hakkı</Link>
            <p className="hint">Siparişe özel yürürlükteki koşullar son inceleme adımında gösterilir.</p></div>
        </details>}
        {review && <CheckoutReviewPanel review={review} accepted={reviewAccepted} onAccept={setReviewAccepted} />}
        {user ? <button type="button" onClick={handleOdemeYap} disabled={loading || sepetMesgul || !methods.includes(paymentMethod) || eksikBakiye > 0 || Boolean(review && !reviewAccepted)} aria-busy={loading} className="button mt-4 w-full">
          {paymentMethod === 'bakiye' ? <Wallet size={19} aria-hidden="true" /> : <CreditCard size={19} aria-hidden="true" />}{loading ? 'İşleniyor…' : !review ? 'Sipariş bilgilerini incele' : paymentMethod === 'havale' ? 'Havale ile sipariş oluştur' : paymentMethod === 'bakiye' ? 'Bakiyemden öde ve siparişi ver' : 'Ödemeye geç'}
        </button> : <div className="mt-4 grid gap-2">
          <Link to="/giris?redirect=/sepet" className="button w-full"><ShoppingBag size={19} aria-hidden="true" />Giriş yap ve siparişi tamamla</Link>
          <Link to="/kayit" className="button ghost w-full">Hesabınız yok mu? Üye olun</Link>
          <p className="hint text-center">Sepetiniz bu cihazda saklanır, giriş yapınca hesabınıza aktarılır.</p>
        </div>}
        <p className="pay"><ShieldCheck size={19} aria-hidden="true" /><span>{paymentMethod === 'havale' ? 'Sipariş oluşturunca tutar ve transfer açıklaması gösterilir. Ödemeniz onaylanana kadar sipariş havale bekler.' : paymentMethod === 'bakiye' ? 'Tutar bakiyenizden düşer ve siparişiniz hemen işleme alınır. Sipariş iptal edilirse tutar bakiyenize döner.' : 'Ödeme PayTR üzerinden güvenli sayfada tamamlanır; kart bilgileriniz bu sitede saklanmaz.'}</span></p>
      </aside>
    </div>
  </section>
}

function CartError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div role="alert" className="notice bad"><AlertCircle size={18} aria-hidden="true" /><span>{message}</span><button type="button" onClick={onRetry} className="textBtn"><RotateCcw size={16} aria-hidden="true" />Tekrar dene</button></div>
}
