import { useCallback, useEffect, useState } from 'react'
import { Percent, Save, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { formatMarkup, MARKUP_MAX, MARKUP_MIN, markupPercent, parseMarkup, ROUND_STEPS } from '../../lib/retail-markup'

type Secenek = { id: string; ad: string }
type Fiyatlama = { marj: number; yuvarlama: number; marka: Record<string, number>; kategori: Record<string, number> }

type Props = {
  markalar: Secenek[]
  kategoriler: Secenek[]
  seciliUrunler: string[]
  onSecimiTemizle: () => void
  onDegisti: () => void
}

const inputClass = 'min-h-10 w-full min-w-0 rounded-lg border border-gray-300 px-3 text-sm'
const buttonClass = 'inline-flex min-h-10 items-center justify-center gap-1 rounded-lg px-3 text-sm font-medium disabled:opacity-50'

// Perakende fiyat = toptan × marj, seçilen adıma yukarı yuvarlanır. Öncelik:
// elle fiyat > ürün marjı > marka marjı > kategori marjı > genel marj.
export default function PerakendeMarjPaneli({ markalar, kategoriler, seciliUrunler, onSecimiTemizle, onDegisti }: Props) {
  const [fiyatlama, setFiyatlama] = useState<Fiyatlama | null>(null)
  const [genelMarj, setGenelMarj] = useState('')
  const [yuvarlama, setYuvarlama] = useState(5)
  const [kapsam, setKapsam] = useState<'marka' | 'kategori'>('marka')
  const [hedef, setHedef] = useState('')
  const [kapsamMarj, setKapsamMarj] = useState('')
  const [urunMarj, setUrunMarj] = useState('')
  const [busy, setBusy] = useState(false)

  const yukle = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_retail_pricing')
    if (error) { toast.error('Marj ayarları okunamadı: ' + error.message); return }
    const value = data as Fiyatlama
    setFiyatlama(value)
    setGenelMarj(formatMarkup(value.marj))
    setYuvarlama(Number(value.yuvarlama))
  }, [])

  useEffect(() => { void yukle() }, [yukle])

  async function calistir(islem: () => PromiseLike<{ error: { message: string } | null }>, basari: string) {
    setBusy(true)
    try {
      const { error } = await islem()
      if (error) { toast.error(error.message); return false }
      toast.success(basari)
      await yukle()
      onDegisti()
      return true
    } finally {
      setBusy(false)
    }
  }

  function marjOku(text: string) {
    const value = parseMarkup(text)
    if (value === null) toast.error(`Marj ${MARKUP_MIN} ile ${MARKUP_MAX} arasında olmalı (ör. 1,7)`)
    return value
  }

  async function genelKaydet() {
    const marj = marjOku(genelMarj)
    if (marj === null) return
    await calistir(() => supabase.rpc('admin_set_retail_settings', { p_marj: marj, p_yuvarlama: yuvarlama }), 'Genel marj ve yuvarlama kaydedildi')
  }

  async function kapsamUygula(sil: boolean, id = hedef, tur = kapsam) {
    if (!id) { toast.error(tur === 'marka' ? 'Marka seçin' : 'Kategori seçin'); return }
    const marj = sil ? null : marjOku(kapsamMarj)
    if (!sil && marj === null) return
    const ok = await calistir(() => supabase.rpc('admin_set_markup', { p_kapsam: tur, p_ids: [id], p_marj: marj }),
      sil ? 'Özel marj kaldırıldı' : 'Marj uygulandı')
    if (ok && !sil) setKapsamMarj('')
  }

  async function urunlereUygula(sil: boolean) {
    if (seciliUrunler.length === 0) { toast.error('Önce listeden ürün seçin'); return }
    const marj = sil ? null : marjOku(urunMarj)
    if (!sil && marj === null) return
    const ok = await calistir(() => supabase.rpc('admin_set_markup', { p_kapsam: 'urun', p_ids: seciliUrunler, p_marj: marj }),
      sil ? `${seciliUrunler.length} üründen özel marj kaldırıldı` : `${seciliUrunler.length} ürüne marj uygulandı`)
    if (ok) { setUrunMarj(''); onSecimiTemizle() }
  }

  const ozelListe = fiyatlama ? [
    ...Object.entries(fiyatlama.marka).map(([id, marj]) => ({ tur: 'marka' as const, id, marj, ad: markalar.find(m => m.id === id)?.ad || 'Silinmiş marka' })),
    ...Object.entries(fiyatlama.kategori).map(([id, marj]) => ({ tur: 'kategori' as const, id, marj, ad: kategoriler.find(k => k.id === id)?.ad || 'Silinmiş kategori' })),
  ] : []
  const secenekler = kapsam === 'marka' ? markalar : kategoriler
  const ornekMarj = parseMarkup(genelMarj)

  return (
    <details className="mb-4 rounded-lg border border-gray-200 bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-2 text-sm font-semibold text-gray-900">
        <Percent className="h-4 w-4 text-brand" aria-hidden="true" />
        <span>Perakende fiyat marjı</span>
        {fiyatlama && <span className="font-normal text-gray-600">Genel: toptan × {formatMarkup(fiyatlama.marj)}, {fiyatlama.yuvarlama} TL'ye yuvarla</span>}
        {seciliUrunler.length > 0 && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-800">{seciliUrunler.length} ürün seçili</span>}
      </summary>
      <div className="grid gap-4 border-t p-4 lg:grid-cols-3">
        <section className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">Genel marj</h3>
          <p className="text-xs text-gray-600">Özel marjı olmayan bütün ürünlere uygulanır. Bayi ve XML her zaman toptan fiyatı görür.</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0 text-xs text-gray-700">Marj (×)
              <input value={genelMarj} onChange={e => setGenelMarj(e.target.value)} inputMode="decimal" className={inputClass} aria-label="Genel marj" />
            </label>
            <label className="min-w-0 text-xs text-gray-700">Yuvarlama
              <select value={yuvarlama} onChange={e => setYuvarlama(Number(e.target.value))} className={inputClass} aria-label="Fiyat yuvarlama adımı">
                {ROUND_STEPS.map(step => <option key={step} value={step}>{step} TL</option>)}
              </select>
            </label>
          </div>
          {ornekMarj !== null && <p className="text-xs text-gray-600">Örnek: 100 TL toptan → {Math.ceil(Math.round(100 * ornekMarj * 1000) / 1000 / yuvarlama) * yuvarlama} TL (%{markupPercent(ornekMarj)} kâr payı)</p>}
          <button type="button" disabled={busy || !fiyatlama} onClick={() => void genelKaydet()} className={`${buttonClass} w-full bg-brand text-white`}>
            <Save className="h-4 w-4" aria-hidden="true" /> Kaydet
          </button>
        </section>

        <section className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">Marka / kategori marjı</h3>
          <p className="text-xs text-gray-600">Marka marjı kategoriden önce gelir. Üst kategoriye verilen marj alt kategorilere de geçer.</p>
          <div className="grid grid-cols-2 gap-2">
            <select value={kapsam} onChange={e => { setKapsam(e.target.value as 'marka' | 'kategori'); setHedef('') }} className={inputClass} aria-label="Marj türü">
              <option value="marka">Marka</option>
              <option value="kategori">Kategori</option>
            </select>
            <input value={kapsamMarj} onChange={e => setKapsamMarj(e.target.value)} inputMode="decimal" placeholder="Marj, ör. 1,5" className={inputClass} aria-label="Marka veya kategori marjı" />
          </div>
          <select value={hedef} onChange={e => setHedef(e.target.value)} className={inputClass} aria-label={kapsam === 'marka' ? 'Marka seçin' : 'Kategori seçin'}>
            <option value="">{kapsam === 'marka' ? 'Marka seçin' : 'Kategori seçin'}</option>
            {secenekler.map(s => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => void kapsamUygula(false)} className={`${buttonClass} bg-brand text-white`}>Uygula</button>
            <button type="button" disabled={busy} onClick={() => void kapsamUygula(true)} className={`${buttonClass} border border-gray-300 text-gray-700`}>Kaldır</button>
          </div>
          {ozelListe.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
              {ozelListe.map(item => (
                <li key={item.tur + item.id} className="flex min-w-0 items-center justify-between gap-2 rounded bg-gray-50 px-2 py-1">
                  <span className="min-w-0 truncate">{item.tur === 'marka' ? 'Marka' : 'Kategori'}: {item.ad} · × {formatMarkup(item.marj)}</span>
                  <button type="button" disabled={busy} onClick={() => void kapsamUygula(true, item.id, item.tur)} className="min-h-8 min-w-8 text-red-600" aria-label={`${item.ad} özel marjını kaldır`}>
                    <Trash2 className="mx-auto h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">Seçili ürünler ({seciliUrunler.length})</h3>
          <p className="text-xs text-gray-600">Listeden kutucukla ürün seçin. Ürüne özel marj, marka ve kategori marjından önce gelir.</p>
          <input value={urunMarj} onChange={e => setUrunMarj(e.target.value)} inputMode="decimal" placeholder="Marj, ör. 2" className={inputClass} aria-label="Seçili ürünlerin marjı" />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy || seciliUrunler.length === 0} onClick={() => void urunlereUygula(false)} className={`${buttonClass} bg-brand text-white`}>Seçililere uygula</button>
            <button type="button" disabled={busy || seciliUrunler.length === 0} onClick={() => void urunlereUygula(true)} className={`${buttonClass} border border-gray-300 text-gray-700`}>Özel marjı kaldır</button>
          </div>
          {seciliUrunler.length > 0 && (
            <button type="button" onClick={onSecimiTemizle} className={`${buttonClass} w-full text-orange-700`}>
              <X className="h-4 w-4" aria-hidden="true" /> Seçimi temizle
            </button>
          )}
        </section>
      </div>
    </details>
  )
}
