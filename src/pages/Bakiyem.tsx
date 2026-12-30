import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileText, Gift, Upload, X } from 'lucide-react'
import toast from 'react-hot-toast'
import AccountShell, { AccountLoading } from '../components/AccountShell'
import BankTransferDetails from '../components/BankTransferDetails'
import IconButton from '../components/IconButton'
import { Empty } from '../components/Motif'
import { Status, type StatusTone } from '../components/OrderStatus'
import { useAuth } from '../contexts/AuthContext'
import {
  bakiyeHatasi, HAREKET_ADLARI, HAREKET_SUTUNLARI, hareketTutari, hediyeHesapla, isaretliFiyat, kampanyaCumlesi, TALEP_DURUMLARI, TALEP_SUTUNLARI,
  tarihSaat, tutarOku, useBakiye, type BakiyeHareketi, type BakiyeKampanyasi, type BakiyeTalebi,
} from '../lib/bakiye'
import { formatPrice } from '../lib/currency'
import { validTransferDetails, type BankDetails } from '../lib/payment-methods'
import { supabase } from '../lib/supabase'
import { dosyaVerisi, invokeErrorMessage, MAX_XML_ORDER_FILE } from '../lib/xml-order'

const SAYFA = 20
const DOSYA_TURLERI = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const TON: Record<BakiyeTalebi['durum'], StatusTone> = { bekliyor: 'wait', onaylandi: 'done', reddedildi: 'stop', iptal: 'off' }

export default function Bakiyem() {
  const { user, musteriData, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const { hedef, hesap, toplam, loading, error, yenile } = useBakiye()
  const [banka, setBanka] = useState<BankDetails | null | undefined>()
  const [kampanyalar, setKampanyalar] = useState<BakiyeKampanyasi[]>([])
  const [talepler, setTalepler] = useState<BakiyeTalebi[]>([])
  const [hareketler, setHareketler] = useState<BakiyeHareketi[]>([])
  const [devam, setDevam] = useState(false)
  const [listeHatasi, setListeHatasi] = useState(false)
  const [tutar, setTutar] = useState('')
  const [not, setNot] = useState('')
  const [dekont, setDekont] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  // Cevap kaybolursa aynı form aynı anahtarla gider; sunucu ikinci talep açmaz.
  const anahtar = useRef<{ imza: string; key: string } | null>(null)
  const musteriId = musteriData?.id

  useEffect(() => { if (!authLoading && !user) navigate('/giris?redirect=/bakiyem') }, [authLoading, user, navigate])

  const hareketGetir = useCallback(async (sonSira?: number) => {
    let query = supabase.from('bakiye_hareketleri').select(HAREKET_SUTUNLARI).eq('musteri_id', musteriId).order('sira', { ascending: false }).limit(SAYFA + 1)
    if (sonSira) query = query.lt('sira', sonSira)
    const { data, error: queryError } = await query
    if (queryError) { setListeHatasi(true); return }
    const yeni = data.slice(0, SAYFA) as BakiyeHareketi[]
    setDevam(data.length > SAYFA)
    setHareketler(current => sonSira ? [...current, ...yeni] : yeni)
  }, [musteriId])
  const listeleriGetir = useCallback(async () => {
    setListeHatasi(false)
    const [talep] = await Promise.all([
      supabase.from('bakiye_talepleri').select(TALEP_SUTUNLARI).eq('musteri_id', musteriId).order('olusturma_tarihi', { ascending: false }).limit(10),
      hareketGetir(),
    ])
    if (talep.error) setListeHatasi(true)
    else setTalepler(talep.data as BakiyeTalebi[])
  }, [musteriId, hareketGetir])
  useEffect(() => {
    if (!hedef || !musteriId) return
    void listeleriGetir()
    void supabase.from('bakiye_kampanyalari').select('id, ad, alt_tutar, hediye_turu, hediye_degeri').order('alt_tutar').then(({ data }) => setKampanyalar((data || []) as BakiyeKampanyasi[]))
    void supabase.from('checkout_payment_settings').select('*').single().then(({ data }) => setBanka(data && validTransferDetails(data) ? data : null))
  }, [hedef, musteriId, listeleriGetir])

  if (authLoading || !user || loading) return <AccountLoading />
  if (!hedef) return <AccountShell title="Bakiyem"><Empty title={error ? 'Bakiye bilgisi alınamadı' : 'Bakiye hesabınız yok'}><p>{error ? 'Bağlantınızı kontrol edip tekrar deneyin.' : 'Bakiye, onaylı bayi ve XML müşterileri içindir.'}</p>
    {error ? <button type="button" className="button" onClick={() => void yenile()}>Tekrar dene</button> : <Link to="/hesabim" className="button">Hesabıma dön</Link>}</Empty></AccountShell>

  const deger = tutarOku(tutar)
  const gecerli = deger != null && deger >= 1
  const hediye = hediyeHesapla(kampanyalar, deger)
  const bekleyen = talepler.filter(talep => talep.durum === 'bekliyor')

  async function gonder(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    if (!gecerli) { toast.error('Geçerli bir tutar yazın'); return }
    setSaving(true)
    try {
      const imza = JSON.stringify([deger, not.trim(), dekont?.name, dekont?.size, dekont?.lastModified])
      if (anahtar.current?.imza !== imza) anahtar.current = { imza, key: crypto.randomUUID() }
      const { data, error: sendError } = await supabase.functions.invoke('bakiye', { body: {
        action: 'talep', tutar: deger, anahtar: anahtar.current.key, not: not.trim() || undefined,
        ...(dekont ? { dekont: await dosyaVerisi(dekont), dekontAdi: dekont.name } : {}),
      } })
      if (sendError || data?.error) throw new Error(await invokeErrorMessage(sendError, data, 'Talep gönderilemedi, tekrar deneyin'))
      anahtar.current = null
      setTutar(''); setNot(''); setDekont(null)
      toast.success(`${data.data.talepNo} numaralı talebiniz alındı`)
      await listeleriGetir()
    } catch (sendError: any) { console.error(sendError); toast.error(sendError.message) } finally { setSaving(false) }
  }

  async function vazgec(talep: BakiyeTalebi) {
    if (!window.confirm(`${talep.talep_no} numaralı talepten vazgeçilsin mi? Havaleyi gönderdiyseniz vazgeçmeyin.`)) return
    const { error: cancelError } = await supabase.rpc('bakiye_talep_iptal', { p_talep_id: talep.id })
    if (cancelError) toast.error(bakiyeHatasi(cancelError, 'Talep iptal edilemedi'))
    else toast.success('Talep iptal edildi')
    await Promise.all([listeleriGetir(), yenile()])
  }

  return <AccountShell title="Bakiyem" lead="Havale ile bakiye yükleyin, siparişlerinizi bakiyenizden ödeyin.">
    <div className="order">
      <dl className="facts balance"><div><dt>Kullanılabilir bakiye</dt><dd className="big">{formatPrice(toplam)}</dd></div>
        <div><dt>Yatırdığınız</dt><dd>{formatPrice(Number(hesap.ana_bakiye))}</dd></div><div><dt>Hediye</dt><dd>{formatPrice(Number(hesap.hediye_bakiye))}</dd></div></dl>
      <p>Siparişte önce yatırdığınız tutar, sonra hediye kullanılır. Hediye bakiye yalnız alışverişte geçerlidir, para olarak ödenmez.</p>
    </div>

    {listeHatasi && <div role="alert" className="notice bad"><span>Hareketleriniz yüklenemedi.</span><button type="button" className="textBtn" onClick={() => void listeleriGetir()}>Tekrar dene</button></div>}

    {bekleyen.length > 0 && <h2 className="sub">Bekleyen talepleriniz</h2>}
    {bekleyen.map(talep => <article key={talep.id} className="order">
      <TalepBasligi talep={talep} />
      {banka && <BankTransferDetails details={banka} reference={talep.talep_no} hint="Havale açıklamasına bu talep numarasını yazın. Havaleniz hesabımıza ulaşıp onaylanınca bakiyenize eklenir." />}
      {banka === null && <p>Havale bilgileri şu anda gösterilemiyor. <Link to="/bize-ulasin" className="link">Bize ulaşın</Link>, hesap bilgilerini iletelim.</p>}
      <div className="orderFoot"><small>{talep.dekont_adi ? `Dekont: ${talep.dekont_adi}` : 'Dekont eklenmedi'}</small><button type="button" className="textBtn danger" onClick={() => void vazgec(talep)}>Talepten vazgeç</button></div>
    </article>)}

    <h2 className="sub">Bakiye yükle</h2>
    <form className="order form" onSubmit={gonder} noValidate>
      {kampanyalar.length > 0 && <div className="choices gifts">{kampanyalar.map(kampanya => <button key={kampanya.id} type="button" className="notice" onClick={() => setTutar(String(Number(kampanya.alt_tutar)).replace('.', ','))}><Gift size={18} aria-hidden="true" /><span><b>{kampanya.ad}</b><br />{kampanyaCumlesi(kampanya)}</span></button>)}</div>}
      <label>Yüklemek istediğiniz tutar (TL)<input inputMode="decimal" autoComplete="off" value={tutar} placeholder="1.000" aria-invalid={Boolean(tutar && !gecerli)} onChange={event => setTutar(event.target.value)} /></label>
      {tutar && <p role="status">{!gecerli ? 'Tutarı 1.000 veya 1.000,50 biçiminde yazın.' : hediye ? <>Havale tutarı <b>{formatPrice(deger)}</b>, bakiyenize geçecek <b>{formatPrice(deger + hediye.hediye)}</b> ({formatPrice(hediye.hediye)} hediye).</> : <>Bakiyenize <b>{formatPrice(deger)}</b> eklenecek.</>}</p>}
      <div className="fieldGroup"><b>Dekont (isteğe bağlı)</b>{dekont ? <div className="upload picked"><FileText size={20} aria-hidden="true" /><span>{dekont.name}<small>{(dekont.size / 1024 / 1024).toFixed(2).replace('.', ',')} MB</small></span><IconButton label="Dekontu kaldır" onClick={() => setDekont(null)}><X size={18} aria-hidden="true" /></IconButton></div>
        : <label className="upload"><Upload size={20} aria-hidden="true" /><span>Dekont seç <small>JPG, PNG, WEBP veya PDF, en fazla 8 MB</small></span><input type="file" className="sr-only" accept={DOSYA_TURLERI.join(',')} onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          if (!DOSYA_TURLERI.includes(file.type)) { toast.error('Yalnızca JPG, PNG, WEBP veya PDF yükleyebilirsiniz'); return }
          if (file.size > MAX_XML_ORDER_FILE) { toast.error('Dosya en fazla 8 MB olabilir'); return }
          setDekont(file)
        }} /></label>}</div>
      <label>Not (isteğe bağlı)<input maxLength={500} value={not} placeholder="Havaleyi yapan kişi farklıysa yazın" onChange={event => setNot(event.target.value)} /></label>
      <p className="hint">Talep gönderince havale bilgileri ve açıklamaya yazacağınız talep numarası gösterilir.</p>
      <button className="button" disabled={saving || !gecerli} aria-busy={saving}>{saving ? 'Gönderiliyor…' : 'Yükleme talebi gönder'}</button>
    </form>

    {talepler.some(talep => talep.durum !== 'bekliyor') && <><h2 className="sub">Sonuçlanan talepler</h2>
      {talepler.filter(talep => talep.durum !== 'bekliyor').map(talep => <article key={talep.id} className="order"><TalepBasligi talep={talep} />{talep.karar_notu && <p className="break-words">{talep.karar_notu}</p>}</article>)}</>}

    <h2 className="sub">Bakiye hareketleri</h2>
    {hareketler.length === 0 ? !listeHatasi && <p>Henüz hareket yok.</p> : <div className="order"><div className="orderLines plain moves">{hareketler.map(hareket => <div key={hareket.id}>
      <span className="min-w-0 break-words"><b>{HAREKET_ADLARI[hareket.tur] || hareket.tur}</b><small>{tarihSaat(hareket.olusturma_tarihi)}{hareket.aciklama && ` · ${hareket.aciklama}`}</small></span>
      <span className="text-right"><b>{isaretliFiyat(hareketTutari(hareket))}</b><small>Kalan {formatPrice(Number(hareket.ana_sonra) + Number(hareket.hediye_sonra))}</small></span></div>)}</div>
      {devam && <button type="button" className="button ghost" onClick={() => void hareketGetir(hareketler[hareketler.length - 1].sira)}>Daha eski hareketler</button>}</div>}
  </AccountShell>
}

function TalepBasligi({ talep }: { talep: BakiyeTalebi }) {
  const hediye = talep.durum === 'bekliyor' ? hediyeHesapla(talep.kampanya_anlik, Number(talep.tutar))?.hediye || 0 : Number(talep.hediye_tutar || 0)
  return <div className="orderHead"><div><b>{formatPrice(Number(talep.onaylanan_tutar ?? talep.tutar))}{hediye > 0 && ` + ${formatPrice(hediye)} hediye`}</b><small>{talep.talep_no} · {tarihSaat(talep.olusturma_tarihi)}</small></div><Status tone={TON[talep.durum]}>{TALEP_DURUMLARI[talep.durum]}</Status></div>
}
