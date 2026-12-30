import { useState } from 'react'
import { Gift, Pencil, Plus, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import AccessibleModal from './AccessibleModal'
import { supabase } from '../../lib/supabase'
import { hediyeHesapla, kampanyaCumlesi, kampanyaDurumu, kisaFiyat, tutarOku, type YonetimKampanyasi } from '../../lib/bakiye'

const HEDEFLER = { hepsi: 'Bayiler ve XML müşterileri', bayi: 'Yalnız bayiler', xml_musteri: 'Yalnız XML müşterileri' }
const bosForm = { ad: '', alt: '', tur: 'tutar' as 'tutar' | 'yuzde', deger: '', hedef: 'hepsi' as YonetimKampanyasi['hedef'], baslangic: '', bitis: '' }
const yaz = (value: number) => String(Number(value)).replace('.', ',')
const gun = (value: string | null) => value ? new Date(value).toLocaleDateString('sv-SE') : ''
const tarih = (value: string) => new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

export default function BakiyeKampanyalari({ kampanyalar, onChanged }: { kampanyalar: YonetimKampanyasi[]; onChanged: () => Promise<void> }) {
  const [duzenlenen, setDuzenlenen] = useState<YonetimKampanyasi | null>(null)
  const [acik, setAcik] = useState(false)
  const [form, setForm] = useState(bosForm)
  const [saving, setSaving] = useState(false)
  const alt = tutarOku(form.alt)
  const deger = tutarOku(form.deger)
  const hata = form.ad.trim().length < 2 ? 'Kampanyaya bir ad verin.'
    : !alt || alt < 1 ? 'En az yükleme tutarını yazın.'
      : !deger ? 'Hediye miktarını yazın.'
        : form.tur === 'yuzde' && deger > 100 ? 'Hediye yüzdesi 100’ü geçemez.'
          : form.tur === 'tutar' && deger > alt ? 'Hediye, yüklenen tutardan büyük olamaz.'
            : form.bitis && form.bitis < (form.baslangic || gun(new Date().toISOString())) ? 'Bitiş tarihi başlangıçtan önce olamaz.' : ''
  const ornek = alt && deger && !hata ? hediyeHesapla([{ id: 'x', ad: '', alt_tutar: alt, hediye_turu: form.tur, hediye_degeri: deger }], alt)?.hediye ?? null : null

  function ac(kampanya?: YonetimKampanyasi) {
    setDuzenlenen(kampanya || null)
    setForm(kampanya ? { ad: kampanya.ad, alt: yaz(kampanya.alt_tutar), tur: kampanya.hediye_turu, deger: yaz(kampanya.hediye_degeri), hedef: kampanya.hedef, baslangic: gun(kampanya.baslangic), bitis: gun(kampanya.bitis) } : bosForm)
    setAcik(true)
  }

  async function kaydet(event: React.FormEvent) {
    event.preventDefault()
    if (hata) { toast.error(hata); return }
    setSaving(true)
    const values = {
      ad: form.ad.trim(), alt_tutar: alt, hediye_turu: form.tur, hediye_degeri: deger, hedef: form.hedef,
      ...(form.baslangic ? form.baslangic === gun(duzenlenen?.baslangic || null) ? {} : { baslangic: new Date(`${form.baslangic}T00:00:00`).toISOString() } : duzenlenen ? { baslangic: new Date().toISOString() } : {}),
      // Bitiş günü dahildir.
      bitis: form.bitis ? new Date(`${form.bitis}T23:59:59`).toISOString() : null,
    }
    const { error } = duzenlenen
      ? await supabase.from('bakiye_kampanyalari').update(values).eq('id', duzenlenen.id).select('id').single()
      : await supabase.from('bakiye_kampanyalari').insert(values).select('id').single()
    setSaving(false)
    if (error) { console.error(error); toast.error('Kampanya kaydedilemedi'); return }
    toast.success(duzenlenen ? 'Kampanya güncellendi' : 'Kampanya yayında')
    setAcik(false)
    await onChanged()
  }

  async function durumDegistir(kampanya: YonetimKampanyasi) {
    const { error } = await supabase.from('bakiye_kampanyalari').update({ aktif: !kampanya.aktif }).eq('id', kampanya.id).select('id').single()
    if (error) { toast.error('Kampanya değiştirilemedi'); return }
    toast.success(kampanya.aktif ? 'Kampanya kapatıldı' : 'Kampanya açıldı')
    await onChanged()
  }

  async function sil(kampanya: YonetimKampanyasi) {
    if (!window.confirm(`“${kampanya.ad}” kampanyası silinsin mi?`)) return
    const { error } = await supabase.from('bakiye_kampanyalari').delete().eq('id', kampanya.id).select('id').single()
    if (error) { toast.error(error.code === '23503' ? 'Bu kampanyadan hediye verilmiş, silinemez. “Kapat” ile durdurabilirsiniz.' : 'Kampanya silinemedi'); return }
    toast.success('Kampanya silindi')
    await onChanged()
  }

  const input = 'mt-1 min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 text-base'
  const button = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-300 px-4 text-sm text-gray-800 hover:bg-gray-50'
  return <section aria-label="Yükleme kampanyaları">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <p className="min-w-0 max-w-2xl text-sm text-gray-600">Birden fazla kademe açabilirsiniz. Müşteri, yüklediği tutara uyan kampanyalardan yalnız en yüksek hediyeyi alır; hediyeler toplanmaz.</p>
      <button type="button" onClick={() => ac()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-5 text-white"><Plus className="h-5 w-5" aria-hidden="true" />Yeni kampanya</button>
    </div>
    {kampanyalar.length === 0 ? <div className="rounded-lg bg-white p-8 text-center text-sm text-gray-600 shadow-sm"><Gift className="mx-auto mb-3 h-8 w-8 text-gray-400" aria-hidden="true" />Henüz kampanya yok. Örnek: 1.000 TL yükleyene 100 TL hediye.</div>
      : <ul className="grid gap-3 lg:grid-cols-2">{kampanyalar.map(kampanya => {
        const [durum, renk] = kampanyaDurumu(kampanya)
        return <li key={kampanya.id} className="min-w-0 rounded-lg bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3"><h2 className="min-w-0 break-words text-lg font-semibold text-gray-900">{kampanya.ad}</h2><span className={`shrink-0 rounded-full px-2 py-1 text-xs ${renk}`}>{durum}</span></div>
          <p className="mt-1 font-medium text-gray-900">{kampanyaCumlesi(kampanya)}</p>
          <p className="mt-1 text-sm text-gray-600">{HEDEFLER[kampanya.hedef]} · {tarih(kampanya.baslangic)} – {kampanya.bitis ? tarih(kampanya.bitis) : 'süresiz'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button} onClick={() => ac(kampanya)}><Pencil className="h-4 w-4" aria-hidden="true" />Düzenle</button>
            <button type="button" className={button} onClick={() => void durumDegistir(kampanya)}>{kampanya.aktif ? 'Kapat' : 'Aç'}</button>
            <button type="button" className={button} onClick={() => void sil(kampanya)}><Trash2 className="h-4 w-4" aria-hidden="true" />Sil</button>
          </div>
        </li>
      })}</ul>}

    <AccessibleModal open={acik} title={duzenlenen ? 'Kampanyayı düzenle' : 'Yeni yükleme kampanyası'} onClose={() => setAcik(false)} className="max-w-xl">
      <form onSubmit={kaydet} className="grid gap-4 text-sm font-medium text-gray-700" noValidate>
        <label>Kampanya adı<input className={input} maxLength={120} value={form.ad} placeholder="Yılbaşı yüklemesi" onChange={e => setForm({ ...form, ad: e.target.value })} /></label>
        <label>En az yükleme tutarı (TL)<input className={input} inputMode="decimal" value={form.alt} placeholder="1.000" onChange={e => setForm({ ...form, alt: e.target.value })} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>Hediye türü<select className={input} value={form.tur} onChange={e => setForm({ ...form, tur: e.target.value as 'tutar' | 'yuzde' })}><option value="tutar">Sabit tutar (TL)</option><option value="yuzde">Yüzde (%)</option></select></label>
          <label>{form.tur === 'yuzde' ? 'Hediye yüzdesi' : 'Hediye tutarı (TL)'}<input className={input} inputMode="decimal" value={form.deger} placeholder={form.tur === 'yuzde' ? '10' : '100'} onChange={e => setForm({ ...form, deger: e.target.value })} /></label>
        </div>
        <label>Kimler yararlansın?<select className={input} value={form.hedef} onChange={e => setForm({ ...form, hedef: e.target.value as YonetimKampanyasi['hedef'] })}>{Object.entries(HEDEFLER).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>Başlangıç (boşsa hemen)<input type="date" className={input} value={form.baslangic} onChange={e => setForm({ ...form, baslangic: e.target.value })} /></label>
          <label>Bitiş (boşsa süresiz)<input type="date" className={input} value={form.bitis} onChange={e => setForm({ ...form, bitis: e.target.value })} /></label>
        </div>
        <p role="status" className="rounded-lg bg-gray-50 p-3 font-normal text-gray-800">{alt && ornek ? <>Örnek: müşteri <b>{kisaFiyat(alt)}</b> yatırır, hesabına <b>{kisaFiyat(alt + ornek)}</b> geçer.</> : hata}</p>
        <button type="submit" disabled={saving || Boolean(hata)} className="min-h-11 rounded-lg bg-brand px-5 text-white disabled:opacity-50">{saving ? 'Kaydediliyor…' : duzenlenen ? 'Kaydet' : 'Kampanyayı başlat'}</button>
      </form>
    </AccessibleModal>
  </section>
}
