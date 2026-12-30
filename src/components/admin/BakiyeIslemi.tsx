import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import AccessibleModal from './AccessibleModal'
import { supabase } from '../../lib/supabase'
import { formatPrice } from '../../lib/currency'
import { bakiyeHatasi, bakiyeToplami, hediyeHesapla, kampanyaDurumu, tutarOku, type BakiyeHesabi, type YonetimKampanyasi } from '../../lib/bakiye'

export type BakiyeMusterisi = { id: string; ad: string; tip: string; uygun: boolean; hesap: BakiyeHesabi }
type Islem = 'yukle' | 'hediye' | 'dus' | 'nakit_iade'
const ISLEMLER: Array<[Islem, string, string]> = [
  ['yukle', 'Para yükle', 'Müşteriden aldığınız parayı bakiyesine ekler.'],
  ['hediye', 'Hediye ver', 'Yalnız alışverişte kullanılabilen hediye bakiye ekler.'],
  ['dus', 'Bakiye düş', 'Önce yatırılan paradan, yetmezse hediyeden düşer.'],
  ['nakit_iade', 'Para iadesi kaydet', 'Müşteriye geri gönderdiğiniz parayı bakiyeden düşer. Banka transferini siz yaparsınız.'],
]

export default function BakiyeIslemi({ musteri, kampanyalar, onClose, onDone }: { musteri: BakiyeMusterisi | null; kampanyalar: YonetimKampanyasi[]; onClose: () => void; onDone: () => Promise<void> }) {
  const [islem, setIslem] = useState<Islem>('yukle')
  const [tutar, setTutar] = useState('')
  const [aciklama, setAciklama] = useState('')
  const [kampanya, setKampanya] = useState(true)
  const [hediyeyiSil, setHediyeyiSil] = useState(false)
  const [saving, setSaving] = useState(false)
  // Aynı form ikinci kez gönderilirse (çift tıklama, cevap kaybı) sunucu aynı işlemi tekrarlamaz.
  const anahtar = useRef({ imza: '', key: '' })
  useEffect(() => {
    setIslem(musteri?.uygun === false ? 'dus' : 'yukle'); setTutar(''); setAciklama(''); setKampanya(true); setHediyeyiSil(false); anahtar.current = { imza: '', key: '' }
  }, [musteri?.id, musteri?.uygun])
  if (!musteri) return null

  const ana = Number(musteri.hesap.ana_bakiye); const hediyeBakiye = Number(musteri.hesap.hediye_bakiye); const toplam = bakiyeToplami(musteri.hesap)
  const deger = tutarOku(tutar)
  const uygunKampanya = islem === 'yukle' ? hediyeHesapla(kampanyalar.filter(k => kampanyaDurumu(k)[0] === 'Yayında' && (k.hedef === 'hepsi' || k.hedef === musteri.tip)), deger) : null
  const hediye = kampanya ? uygunKampanya?.hediye || 0 : 0
  const sonra = deger == null ? null : islem === 'yukle' ? toplam + deger + hediye : islem === 'hediye' ? toplam + deger : toplam - deger - (islem === 'nakit_iade' && hediyeyiSil ? hediyeBakiye : 0)
  const hata = tutar && deger == null ? 'Tutarı 1.000 veya 1.000,50 biçiminde yazın.'
    : deger != null && islem === 'dus' && deger > toplam ? `En fazla ${formatPrice(toplam)} düşebilirsiniz.`
      : deger != null && islem === 'nakit_iade' && deger > ana ? `Hediye geri ödenmez; en fazla ${formatPrice(ana)} iade edilebilir.` : ''

  async function kaydet(event: React.FormEvent) {
    event.preventDefault()
    if (!musteri || saving || deger == null || hata) return
    const imza = JSON.stringify([musteri.id, islem, deger, aciklama.trim(), kampanya, hediyeyiSil])
    if (anahtar.current.imza !== imza) anahtar.current = { imza, key: crypto.randomUUID() }
    setSaving(true)
    const { error } = await supabase.rpc('bakiye_elle_islem', {
      p_musteri_id: musteri.id, p_islem: islem, p_tutar: deger, p_aciklama: aciklama.trim(), p_anahtar: anahtar.current.key,
      p_kampanya_uygula: islem === 'yukle' && kampanya, p_hediyeyi_sil: islem === 'nakit_iade' && hediyeyiSil,
    })
    setSaving(false)
    if (error) { console.error(error); toast.error(bakiyeHatasi(error, 'İşlem kaydedilemedi, tekrar deneyin')); return }
    toast.success('Bakiye güncellendi')
    onClose()
    await onDone()
  }

  const input = 'mt-1 min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 text-base'
  return <AccessibleModal open title={musteri.ad} onClose={onClose} className="max-w-xl" closeLabel="Bakiye işlemini kapat">
    <dl className="mb-4 grid grid-cols-3 gap-2 rounded-lg bg-gray-50 p-3 text-sm">
      <div className="min-w-0"><dt className="text-gray-600">Toplam</dt><dd className="break-words font-semibold">{formatPrice(toplam)}</dd></div>
      <div className="min-w-0"><dt className="text-gray-600">Yatırılan</dt><dd className="break-words font-semibold">{formatPrice(ana)}</dd></div>
      <div className="min-w-0"><dt className="text-gray-600">Hediye</dt><dd className="break-words font-semibold">{formatPrice(hediyeBakiye)}</dd></div>
    </dl>
    <form onSubmit={kaydet} className="grid gap-4 text-sm text-gray-700" noValidate>
      <fieldset><legend className="mb-2 font-medium">Ne yapmak istiyorsunuz?</legend>
        <div className="grid gap-2 min-[420px]:grid-cols-2">{ISLEMLER.map(([value, label]) => {
          const kapali = !musteri.uygun && (value === 'yukle' || value === 'hediye')
          return <label key={value} className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 ${islem === value ? 'border-emerald-800 bg-emerald-50 font-semibold' : 'border-gray-300 bg-white'} ${kapali ? 'opacity-50' : 'cursor-pointer'}`}>
            <input type="radio" name="bakiye-islem" value={value} checked={islem === value} disabled={kapali || saving} onChange={() => setIslem(value)} />{label}</label>
        })}</div>
        <p className="mt-2 text-gray-600">{musteri.uygun ? ISLEMLER.find(([value]) => value === islem)?.[2] : 'Bu müşterinin bayi/XML hesabı aktif değil; yalnız bakiye düşebilir veya para iadesi kaydedebilirsiniz.'}</p>
      </fieldset>
      <label className="font-medium">Tutar (TL)<input className={input} inputMode="decimal" value={tutar} placeholder="1.000" autoComplete="off" aria-invalid={Boolean(hata)} onChange={e => setTutar(e.target.value)} /></label>
      {uygunKampanya && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={kampanya} onChange={e => setKampanya(e.target.checked)} /><span>“{uygunKampanya.kampanya.ad}” kampanyasını uygula: <b className="whitespace-nowrap">+{formatPrice(uygunKampanya.hediye)}</b> hediye</span></label>}
      {islem === 'nakit_iade' && hediyeBakiye > 0 && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={hediyeyiSil} onChange={e => setHediyeyiSil(e.target.checked)} /><span>Kalan hediyeyi de sil ({formatPrice(hediyeBakiye)})</span></label>}
      <label className="font-medium">Açıklama<input className={input} maxLength={500} value={aciklama} placeholder="Elden alındı, 30 Aralık" onChange={e => setAciklama(e.target.value)} /><span className="mt-1 block font-normal text-gray-600">Müşteri de bu açıklamayı görür.</span></label>
      {hata ? <p role="alert" className="text-red-700">{hata}</p> : sonra != null && <p role="status" className="rounded-lg bg-gray-50 p-3 text-gray-800">İşlemden sonra bakiye: <b>{formatPrice(sonra)}</b></p>}
      <button type="submit" disabled={saving || deger == null || Boolean(hata) || aciklama.trim().length < 3} aria-busy={saving} className="min-h-11 rounded-lg bg-brand px-5 font-medium text-white disabled:opacity-50">{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
    </form>
  </AccessibleModal>
}
