import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle, FileText, Gift, History, Inbox, RotateCcw, Search, Users, Wallet, XCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import AccessibleModal from '../../components/admin/AccessibleModal'
import BakiyeIslemi, { type BakiyeMusterisi } from '../../components/admin/BakiyeIslemi'
import BakiyeKampanyalari from '../../components/admin/BakiyeKampanyalari'
import { supabase } from '../../lib/supabase'
import { formatPrice } from '../../lib/currency'
import { customerDisplayName } from '../../lib/customer-name'
import { invokeErrorMessage } from '../../lib/xml-order'
import {
  bakiyeHatasi, bakiyeToplami, GERI_ALINABILIR, HAREKET_ADLARI, HAREKET_SUTUNLARI, hareketTutari, hediyeHesapla, isaretliFiyat,
  TALEP_DURUMLARI, TALEP_SUTUNLARI, tarihSaat, tutarOku, type BakiyeHareketi, type BakiyeTalebi, type YonetimKampanyasi,
} from '../../lib/bakiye'

const SEKMELER = [
  { id: 'talepler', ad: 'Talepler', icon: Inbox }, { id: 'musteriler', ad: 'Müşteri bakiyeleri', icon: Users },
  { id: 'kampanyalar', ad: 'Kampanyalar', icon: Gift }, { id: 'hareketler', ad: 'Hareketler', icon: History },
] as const
const SAYFA = 50
const buton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50'
const girdi = 'mt-1 min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 text-base'
const TIP: Record<string, string> = { bayi: 'Bayi', xml_musteri: 'XML müşterisi' }

export default function Bakiye() {
  const [params, setParams] = useSearchParams()
  const sekme = SEKMELER.find(item => item.id === params.get('sekme'))?.id || 'talepler'
  const secilenMusteri = params.get('musteri') || ''
  const [musteriler, setMusteriler] = useState<BakiyeMusterisi[]>([])
  const [talepler, setTalepler] = useState<BakiyeTalebi[]>([])
  const [kampanyalar, setKampanyalar] = useState<YonetimKampanyasi[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [surum, setSurum] = useState(0)
  const [arama, setArama] = useState('')
  const [islemMusterisi, setIslemMusterisi] = useState<BakiyeMusterisi | null>(null)
  const [karar, setKarar] = useState<{ talep: BakiyeTalebi; onay: boolean } | null>(null)

  const yukle = useCallback(async () => {
    const musteriSutunlari = 'id, user_id, ad, soyad, email, bayi_unvani, musteri_tipi, aktif_durum'
    const [musteri, bayi, hesap, bekleyen, sonuclanan, kampanya] = await Promise.all([
      supabase.from('musteriler').select(musteriSutunlari).in('musteri_tipi', ['bayi', 'xml_musteri']),
      supabase.from('bayiler').select('kullanici_id, bayi_adi, aktif'),
      // Müşteri türü sonradan değişse de bakiyesi listede kalır.
      supabase.from('bakiye_hesaplari').select(`musteri_id, ana_bakiye, hediye_bakiye, musteriler(${musteriSutunlari})`),
      supabase.from('bakiye_talepleri').select(TALEP_SUTUNLARI).eq('durum', 'bekliyor').order('olusturma_tarihi'),
      supabase.from('bakiye_talepleri').select(TALEP_SUTUNLARI).neq('durum', 'bekliyor').order('karar_tarihi', { ascending: false }).limit(30),
      supabase.from('bakiye_kampanyalari').select('*').order('alt_tutar'),
    ])
    const error = [musteri, bayi, hesap, bekleyen, sonuclanan, kampanya].find(result => result.error)?.error
    setLoading(false)
    setFailed(Boolean(error))
    if (error) { console.error('Bakiye bilgileri yüklenemedi:', error); return }
    const bayiler = new Map((bayi.data || []).map(row => [row.kullanici_id, row]))
    const hesaplar = new Map((hesap.data || []).map((row: any) => [row.musteri_id, row]))
    const satirlar = new Map<string, any>([...(hesap.data || []).map((row: any) => row.musteriler).filter(Boolean), ...(musteri.data || [])].map(row => [row.id, row]))
    setMusteriler([...satirlar.values()].map(row => {
      const kayit = row.musteri_tipi === 'bayi' ? bayiler.get(row.user_id) : null
      return {
        id: row.id, tip: row.musteri_tipi, ad: kayit?.bayi_adi || row.bayi_unvani || customerDisplayName(row) || row.email || 'İsimsiz müşteri',
        uygun: row.aktif_durum !== false && (row.musteri_tipi === 'xml_musteri' || Boolean(kayit?.aktif)),
        hesap: hesaplar.get(row.id) || { ana_bakiye: 0, hediye_bakiye: 0 },
      }
    }).sort((a, b) => bakiyeToplami(b.hesap) - bakiyeToplami(a.hesap) || a.ad.localeCompare(b.ad, 'tr')))
    setTalepler([...(bekleyen.data || []), ...(sonuclanan.data || [])] as BakiyeTalebi[])
    setKampanyalar((kampanya.data || []) as YonetimKampanyasi[])
    setSurum(value => value + 1)
  }, [])
  useEffect(() => { void yukle() }, [yukle])

  const musteriAdi = useCallback((id: string) => musteriler.find(row => row.id === id)?.ad || 'Müşteri', [musteriler])
  const git = (id: string, musteri = '') => setParams(musteri ? { sekme: id, musteri } : { sekme: id }, { replace: true })
  const bekleyenler = talepler.filter(talep => talep.durum === 'bekliyor')
  const sonuclananlar = talepler.filter(talep => talep.durum !== 'bekliyor')
  const toplam = useMemo(() => musteriler.reduce((sum, row) => ({ ana: sum.ana + Number(row.hesap.ana_bakiye), hediye: sum.hediye + Number(row.hesap.hediye_bakiye) }), { ana: 0, hediye: 0 }), [musteriler])
  const sorgu = arama.trim().toLocaleLowerCase('tr-TR')
  const gorunen = sorgu ? musteriler.filter(row => row.ad.toLocaleLowerCase('tr-TR').includes(sorgu)) : musteriler

  async function dekontAc(talep: BakiyeTalebi) {
    // Pencere tıklama anında açılır; adres gelince yönlenir (açılır pencere engeline takılmaz).
    const pencere = window.open('', '_blank')
    if (pencere) pencere.opener = null
    const { data, error } = await supabase.functions.invoke('bakiye', { body: { action: 'dekont', talepId: talep.id } })
    const url = data?.data?.url
    if (error || !url) { pencere?.close(); toast.error(await invokeErrorMessage(error, data, 'Dekont açılamadı')); return }
    if (pencere) pencere.location.href = url
    else window.location.assign(url)
  }

  return <div className="min-w-0">
    <div className="mb-4"><h1 className="flex items-center gap-3 text-gray-900"><Wallet className="h-8 w-8 shrink-0 text-brand" aria-hidden="true" />Bakiye</h1>
      <p className="mt-2 text-gray-600">Bayi ve XML müşterilerinin ön ödemeleri, hediye kampanyaları ve bakiye hareketleri.</p></div>

    <dl className="mb-4 grid gap-3 min-[420px]:grid-cols-3">
      {[['Bekleyen talep', loading ? '…' : String(bekleyenler.length)], ['Müşterilerin yatırdığı', loading ? '…' : formatPrice(toplam.ana)], ['Kullanılmamış hediye', loading ? '…' : formatPrice(toplam.hediye)]].map(([label, value]) =>
        <div key={label} className="flex min-w-0 items-center justify-between gap-3 rounded-lg bg-white p-4 shadow-sm min-[420px]:block"><dt className="text-sm text-gray-600">{label}</dt><dd className="break-words text-lg font-semibold tabular-nums text-gray-900">{value}</dd></div>)}
    </dl>

    <nav aria-label="Bakiye bölümleri" className="mb-5 grid grid-cols-2 gap-2 lg:flex">
      {SEKMELER.map(({ id, ad, icon: Icon }) => <button key={id} type="button" aria-current={sekme === id ? 'page' : undefined} onClick={() => git(id)}
        className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium lg:px-5 ${sekme === id ? 'border-brand-ink bg-brand-ink text-white' : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'}`}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{ad}{id === 'talepler' && bekleyenler.length > 0 && <span className="rounded-full bg-orange-600 px-2 text-xs text-white">{bekleyenler.length}</span>}</button>)}
    </nav>

    {loading ? <p role="status" className="py-12 text-center text-gray-600">Yükleniyor…</p>
      : failed ? <div role="alert" className="rounded-lg bg-white p-6 text-center text-sm text-red-700 shadow-sm">Bakiye bilgileri yüklenemedi. <button type="button" className="min-h-11 px-3 font-semibold underline" onClick={() => void yukle()}>Tekrar dene</button></div>
        : sekme === 'talepler' ? <section aria-label="Yükleme talepleri">
          {bekleyenler.length === 0 ? <p className="rounded-lg bg-white p-8 text-center text-gray-600 shadow-sm">Bekleyen talep yok.</p>
            : <ul className="grid gap-3 lg:grid-cols-2">{bekleyenler.map(talep => {
              const hediye = hediyeHesapla(talep.kampanya_anlik, Number(talep.tutar))
              return <li key={talep.id} className="min-w-0 rounded-lg bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1"><div className="min-w-0"><h2 className="break-words text-lg font-semibold text-gray-900">{musteriAdi(talep.musteri_id)}</h2><p className="text-sm text-gray-600">{talep.talep_no} · {tarihSaat(talep.olusturma_tarihi)}</p></div>
                  <p className="text-xl font-semibold tabular-nums text-gray-900">{formatPrice(Number(talep.tutar))}</p></div>
                {hediye && <p className="mt-2 text-sm text-green-800"><Gift className="mr-1 inline h-4 w-4" aria-hidden="true" />{hediye.kampanya.ad}: +{formatPrice(hediye.hediye)} hediye</p>}
                {talep.musteri_notu && <p className="mt-2 break-words text-sm text-gray-700">Not: {talep.musteri_notu}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-5 text-sm font-medium text-white" onClick={() => setKarar({ talep, onay: true })}><CheckCircle className="h-4 w-4" aria-hidden="true" />Onayla</button>
                  <button type="button" className={buton} onClick={() => setKarar({ talep, onay: false })}><XCircle className="h-4 w-4" aria-hidden="true" />Reddet</button>
                  {talep.dekont_adi ? <button type="button" className={buton} onClick={() => void dekontAc(talep)}><FileText className="h-4 w-4" aria-hidden="true" />Dekontu aç</button> : <span className="self-center text-sm text-gray-600">Dekont eklenmedi</span>}
                </div>
              </li>
            })}</ul>}
          {sonuclananlar.length > 0 && <><h2 className="mb-2 mt-6 text-gray-900">Son sonuçlananlar</h2>
            <ul className="divide-y rounded-lg bg-white shadow-sm">{sonuclananlar.map(talep => <li key={talep.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 text-sm">
              <div className="min-w-0"><b className="break-words text-gray-900">{musteriAdi(talep.musteri_id)}</b><p className="break-words text-gray-600">{talep.talep_no} · {tarihSaat(talep.karar_tarihi || talep.olusturma_tarihi)}{talep.karar_notu && ` · ${talep.karar_notu}`}</p></div>
              <div className="text-right tabular-nums"><p className="text-gray-900">{formatPrice(Number(talep.onaylanan_tutar ?? talep.tutar))}{Number(talep.hediye_tutar) > 0 && ` + ${formatPrice(Number(talep.hediye_tutar))} hediye`}</p><p className={talep.durum === 'onaylandi' ? 'text-green-800' : 'text-gray-600'}>{TALEP_DURUMLARI[talep.durum]}</p></div>
              {talep.dekont_adi && <button type="button" className={buton} onClick={() => void dekontAc(talep)}><FileText className="h-4 w-4" aria-hidden="true" />Dekont</button>}
            </li>)}</ul></>}
        </section>
          : sekme === 'musteriler' ? <section aria-label="Müşteri bakiyeleri">
            <label className="relative mb-4 block max-w-md"><span className="sr-only">Müşteri ara</span><Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" aria-hidden="true" /><input type="search" value={arama} onChange={e => setArama(e.target.value)} placeholder="Müşteri ara" className="min-h-11 w-full rounded-lg border border-gray-300 bg-white pl-10 pr-3 text-base" /></label>
            {gorunen.length === 0 ? <p className="rounded-lg bg-white p-8 text-center text-gray-600 shadow-sm">{sorgu ? 'Aramaya uyan müşteri yok.' : 'Bayi veya XML müşterisi yok.'}</p>
              : <ul className="divide-y rounded-lg bg-white shadow-sm">{gorunen.map(row => <li key={row.id} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center md:gap-6">
                <div className="min-w-0"><h2 className="break-words text-base font-semibold text-gray-900">{row.ad}</h2><p className="text-sm text-gray-600">{TIP[row.tip] || 'Bireysel müşteri'}{!row.uygun && ' · bakiye kullanamaz (hesap aktif değil)'}</p></div>
                <div className="tabular-nums md:text-right"><p className="text-lg font-semibold text-gray-900">{formatPrice(bakiyeToplami(row.hesap))}</p>{bakiyeToplami(row.hesap) > 0 && <p className="text-sm text-gray-600">{formatPrice(Number(row.hesap.ana_bakiye))} iade edilebilir · {formatPrice(Number(row.hesap.hediye_bakiye))} hediye</p>}</div>
                <div className="flex flex-wrap gap-2"><button type="button" className="inline-flex min-h-11 items-center rounded-lg bg-brand px-4 text-sm font-medium text-white disabled:opacity-50" disabled={!row.uygun && bakiyeToplami(row.hesap) === 0} onClick={() => setIslemMusterisi(row)}>Bakiye işlemi</button>
                  <button type="button" className={buton} onClick={() => git('hareketler', row.id)}>Hareketler</button></div>
              </li>)}</ul>}
          </section>
            : sekme === 'kampanyalar' ? <BakiyeKampanyalari kampanyalar={kampanyalar} onChanged={yukle} />
              : <Hareketler key={`${secilenMusteri}-${surum}`} musteriler={musteriler} musteri={secilenMusteri} onMusteri={id => git('hareketler', id)} musteriAdi={musteriAdi} onChanged={yukle} />}

    <BakiyeIslemi musteri={islemMusterisi} kampanyalar={kampanyalar} onClose={() => setIslemMusterisi(null)} onDone={yukle} />
    {karar && <TalepKarari key={karar.talep.id + karar.onay} {...karar} musteri={musteriAdi(karar.talep.musteri_id)} onClose={() => setKarar(null)} onDone={yukle} />}
  </div>
}

function TalepKarari({ talep, onay, musteri, onClose, onDone }: { talep: BakiyeTalebi; onay: boolean; musteri: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [tutar, setTutar] = useState(String(Number(talep.tutar)).replace('.', ','))
  const [not, setNot] = useState('')
  const [saving, setSaving] = useState(false)
  const deger = tutarOku(tutar)
  const gecerli = deger != null && deger >= 1
  const hediye = hediyeHesapla(talep.kampanya_anlik, deger)

  async function kaydet(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    const { data, error } = await supabase.rpc('bakiye_talep_karar', { p_talep_id: talep.id, p_onay: onay, p_tutar: onay ? deger : null, p_not: not.trim() || null })
    setSaving(false)
    if (error) {
      console.error(error)
      toast.error(bakiyeHatasi(error, 'Karar kaydedilemedi, tekrar deneyin'))
      if (!String(error.message).includes('SONUCLANDI')) return
    } else toast.success(onay ? `${formatPrice(Number(data.tutar) + Number(data.hediye))} bakiyeye eklendi` : 'Talep reddedildi')
    onClose()
    await onDone()
  }

  return <AccessibleModal open title={onay ? 'Havaleyi onayla' : 'Talebi reddet'} onClose={onClose} className="max-w-lg">
    <form onSubmit={kaydet} className="grid gap-4 text-sm text-gray-700" noValidate>
      <p className="break-words"><b>{musteri}</b> · {talep.talep_no} · {formatPrice(Number(talep.tutar))}</p>
      {onay ? <>
        <label className="font-medium">Banka hesabınıza gelen tutar (TL)<input className={girdi} inputMode="decimal" value={tutar} onChange={e => setTutar(e.target.value)} /><span className="mt-1 block font-normal text-gray-600">Farklı bir tutar geldiyse düzeltin.</span></label>
        <label className="font-medium">Not (isteğe bağlı)<input className={girdi} maxLength={500} value={not} onChange={e => setNot(e.target.value)} /></label>
        <p role="status" className="rounded-lg bg-gray-50 p-3 text-gray-800">{gecerli ? <>Bakiyeye eklenecek: <b>{formatPrice(deger + (hediye?.hediye || 0))}</b>{hediye && ` (${formatPrice(hediye.hediye)} hediye, “${hediye.kampanya.ad}”)`}</> : 'Geçerli bir tutar yazın.'}</p>
      </> : <label className="font-medium">Ret nedeni<textarea className={`${girdi} py-2`} rows={3} maxLength={500} value={not} placeholder="Havale hesabımıza ulaşmadı." onChange={e => setNot(e.target.value)} /><span className="mt-1 block font-normal text-gray-600">Müşteri bu açıklamayı görür.</span></label>}
      <button type="submit" disabled={saving || (onay ? !gecerli : not.trim().length < 3)} aria-busy={saving} className="min-h-11 rounded-lg bg-brand px-5 font-medium text-white disabled:opacity-50">{saving ? 'Kaydediliyor…' : onay ? 'Para geldi, bakiyeye ekle' : 'Talebi reddet'}</button>
    </form>
  </AccessibleModal>
}

function Hareketler({ musteriler, musteri, onMusteri, musteriAdi, onChanged }: { musteriler: BakiyeMusterisi[]; musteri: string; onMusteri: (id: string) => void; musteriAdi: (id: string) => string; onChanged: () => Promise<void> }) {
  const [satirlar, setSatirlar] = useState<BakiyeHareketi[]>([])
  const [geriAlinanlar, setGeriAlinanlar] = useState<Set<string>>(new Set())
  const [devam, setDevam] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [geriAl, setGeriAl] = useState<BakiyeHareketi | null>(null)

  const getir = useCallback(async (sonSira?: number) => {
    setLoading(true)
    let query = supabase.from('bakiye_hareketleri').select(HAREKET_SUTUNLARI).order('sira', { ascending: false }).limit(SAYFA + 1)
    if (musteri) query = query.eq('musteri_id', musteri)
    if (sonSira) query = query.lt('sira', sonSira)
    const { data, error } = await query
    setLoading(false)
    setFailed(Boolean(error))
    if (error) { console.error(error); return }
    const yeni = (data || []).slice(0, SAYFA) as BakiyeHareketi[]
    setDevam((data || []).length > SAYFA)
    setSatirlar(current => sonSira ? [...current, ...yeni] : yeni)
    // Ters kayıt her zaman asıl hareketten sonra gelir; liste yeniden eskiye olduğundan daha önce görülmüştür.
    setGeriAlinanlar(current => new Set([...(sonSira ? current : []), ...yeni.map(row => row.geri_alinan_id).filter((id): id is string => Boolean(id))]))
  }, [musteri])
  useEffect(() => { void getir() }, [getir])

  return <section aria-label="Bakiye hareketleri">
    <label className="mb-4 block max-w-md text-sm font-medium text-gray-700">Müşteri<select value={musteri} onChange={e => onMusteri(e.target.value)} className={girdi}><option value="">Tüm müşteriler</option>{musteriler.map(row => <option key={row.id} value={row.id}>{row.ad}</option>)}</select></label>
    {failed ? <p role="alert" className="rounded-lg bg-white p-6 text-center text-sm text-red-700 shadow-sm">Hareketler yüklenemedi. <button type="button" className="min-h-11 px-3 font-semibold underline" onClick={() => void getir()}>Tekrar dene</button></p>
      : satirlar.length === 0 ? <p role="status" className="rounded-lg bg-white p-8 text-center text-gray-600 shadow-sm">{loading ? 'Yükleniyor…' : 'Henüz hareket yok.'}</p>
        : <ul className="divide-y rounded-lg bg-white shadow-sm">{satirlar.map(row => {
          const net = hareketTutari(row); const geriAlindi = geriAlinanlar.has(row.id)
          return <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 p-4 text-sm">
            <div className="min-w-0"><b className="break-words text-gray-900">{HAREKET_ADLARI[row.tur] || row.tur}</b>{geriAlindi && <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">Geri alındı</span>}
              {!musteri && <p className="break-words text-gray-800">{musteriAdi(row.musteri_id)}</p>}
              <p className="break-words text-gray-600">{tarihSaat(row.olusturma_tarihi)}{row.aciklama && ` · ${row.aciklama}`}</p></div>
            <div className="text-right tabular-nums"><p className={`font-semibold ${net > 0 ? 'text-green-800' : 'text-gray-900'}`}>{isaretliFiyat(net)}</p>{Number(row.hediye_tutar) !== 0 && <p className="text-gray-600">{isaretliFiyat(Number(row.hediye_tutar))} hediye</p>}<p className="text-gray-600">Kalan {formatPrice(Number(row.ana_sonra) + Number(row.hediye_sonra))}</p></div>
            {GERI_ALINABILIR.includes(row.tur) && !geriAlindi && <button type="button" className={`${buton} col-span-2 justify-self-start`} onClick={() => setGeriAl(row)}><RotateCcw className="h-4 w-4" aria-hidden="true" />Geri al</button>}
          </li>
        })}</ul>}
    {devam && !failed && <button type="button" disabled={loading} className={`${buton} mt-4 w-full`} onClick={() => void getir(satirlar[satirlar.length - 1].sira)}>{loading ? 'Yükleniyor…' : 'Daha eski hareketler'}</button>}
    {geriAl && <GeriAlma hareket={geriAl} musteri={musteriAdi(geriAl.musteri_id)} onClose={() => setGeriAl(null)} onDone={onChanged} />}
  </section>
}

function GeriAlma({ hareket, musteri, onClose, onDone }: { hareket: BakiyeHareketi; musteri: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [aciklama, setAciklama] = useState('')
  const [saving, setSaving] = useState(false)
  async function kaydet(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    const { error } = await supabase.rpc('bakiye_geri_al', { p_hareket_id: hareket.id, p_aciklama: aciklama.trim() })
    setSaving(false)
    if (error) {
      console.error(error)
      toast.error(String(error.message).includes('BAKIYE_YETERSIZ') ? 'Müşteri bu bakiyenin bir kısmını harcamış; geri alınamaz.' : bakiyeHatasi(error, 'Geri alınamadı, tekrar deneyin'))
      return
    }
    toast.success('Hareket geri alındı')
    onClose()
    await onDone()
  }
  return <AccessibleModal open title="Hareketi geri al" onClose={onClose} className="max-w-lg">
    <form onSubmit={kaydet} className="grid gap-4 text-sm text-gray-700" noValidate>
      <p className="break-words"><b>{musteri}</b> · {HAREKET_ADLARI[hareket.tur]} · {isaretliFiyat(hareketTutari(hareket))}</p>
      <p>Kayıt silinmez; tersine bir “Düzeltme” hareketi eklenir. Varsa hediyesi de geri alınır.</p>
      <label className="font-medium">Neden geri alıyorsunuz?<input className={girdi} maxLength={500} value={aciklama} placeholder="Yanlış müşteriye girildi" onChange={e => setAciklama(e.target.value)} /><span className="mt-1 block font-normal text-gray-600">Müşteri de bu açıklamayı görür.</span></label>
      <button type="submit" disabled={saving || aciklama.trim().length < 3} aria-busy={saving} className="min-h-11 rounded-lg bg-brand px-5 font-medium text-white disabled:opacity-50">{saving ? 'Geri alınıyor…' : 'Geri al'}</button>
    </form>
  </AccessibleModal>
}
