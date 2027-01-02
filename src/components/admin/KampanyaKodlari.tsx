import { useCallback, useEffect, useState } from 'react'
import { Copy, Plus, RefreshCw, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'

type KampanyaOzeti = { id: string; kod: string; ad: string }
type KampanyaKodu = { id: string; kampanya_id: string; kod: string; kullanildi: boolean | null; created_at: string; siparis: { siparis_no: string; odeme_durumu: string } | null }

const LISTE_SINIRI = 1000
const field = 'min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'
const button = 'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm disabled:opacity-50'
// Okurken karışan 0/O ve 1/I harfleri yoktur; 32 harf olduğu için dağılım eşittir.
const HARFLER = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const rastgele = () => [...crypto.getRandomValues(new Uint8Array(8))].map(value => HARFLER[value & 31]).join('')

export default function KampanyaKodlari({ kampanyalar }: { kampanyalar: KampanyaOzeti[] }) {
  const [kodlar, setKodlar] = useState<KampanyaKodu[]>([])
  const [durum, setDurum] = useState<'loading' | 'ready' | 'error'>('loading')
  const [secilen, setSecilen] = useState('')
  const [adet, setAdet] = useState('10')
  const [mesgul, setMesgul] = useState(false)
  const kampanyaId = secilen || (kampanyalar.length === 1 ? kampanyalar[0].id : '')

  const yukle = useCallback(async () => {
    let query = supabase.from('kampanya_kodlari').select('id, kampanya_id, kod, kullanildi, created_at, siparis:siparisler!kampanya_kodlari_siparis_id_fkey(siparis_no, odeme_durumu)')
    if (kampanyaId) query = query.eq('kampanya_id', kampanyaId)
    const { data, error } = await query.order('created_at', { ascending: false }).order('id').limit(LISTE_SINIRI)
    if (error) { console.error('Kodlar yüklenemedi:', error); setDurum('error'); return }
    setKodlar(data as unknown as KampanyaKodu[])
    setDurum('ready')
  }, [kampanyaId])
  useEffect(() => { void yukle() }, [yukle])

  async function olustur(event: React.FormEvent) {
    event.preventDefault()
    const kampanya = kampanyalar.find(row => row.id === kampanyaId), sayi = Number(adet)
    if (!kampanya) { toast.error('Kampanya seçin'); return }
    if (!Number.isInteger(sayi) || sayi < 1 || sayi > 100) { toast.error('Adet 1 ile 100 arasında olmalı'); return }
    setMesgul(true)
    const { error } = await supabase.from('kampanya_kodlari').insert(Array.from({ length: sayi }, () => ({ kampanya_id: kampanya.id, kod: `${kampanya.kod}-${rastgele()}`, kullanildi: false })))
    setMesgul(false)
    if (error) { console.error('Kod oluşturma hatası:', error); toast.error('Kodlar oluşturulamadı. Tekrar deneyin.'); return }
    toast.success(`${sayi} kod oluşturuldu`)
    void yukle()
  }

  async function kopyala(text: string, mesaj: string) {
    try { await navigator.clipboard.writeText(text); toast.success(mesaj) } catch { toast.error('Kopyalanamadı. Kodu elle seçip kopyalayın.') }
  }

  async function sil(kod: KampanyaKodu) {
    if (!confirm(`${kod.kod} kodu silinsin mi? Bu kodu verdiğiniz müşteri artık kullanamaz.`)) return
    setMesgul(true)
    // Bu sırada bir siparişte kullanıldıysa silinmez.
    const { data, error } = await supabase.from('kampanya_kodlari').delete().eq('id', kod.id).eq('kullanildi', false).select('id')
    setMesgul(false)
    if (error) toast.error('Kod silinemedi')
    else if (!data?.length) toast.error('Kod bu sırada kullanılmış, silinmedi')
    else toast.success('Kod silindi')
    void yukle()
  }

  const bos = kodlar.filter(kod => !kod.kullanildi)
  if (!kampanyalar.length) return <div className="rounded-xl border border-gray-200 bg-white p-5 text-sm leading-6 text-gray-700">
    <b className="block text-base text-gray-900">Tek kullanımlık kodla açılan kampanya yok</b>
    “Kampanyalar” sekmesinde yeni bir kampanya açın ve “Kampanya nasıl kullanılır?” alanında “Gizli: yalnız tek kullanımlık kodla açılır” seçeneğini işaretleyin. Kodları sonra burada üretirsiniz.
  </div>

  return <div className="grid min-w-0 gap-4">
    <form onSubmit={olustur} className="grid min-w-0 gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end sm:p-5">
      <p className="text-sm leading-6 text-gray-600 sm:col-span-3">Her kod tek siparişte geçer. Müşteri sepette “Kod gir” ile kullanır. Ödeme başarısız olur veya sipariş iptal edilirse kod yeniden kullanılabilir.</p>
      <label className="block min-w-0 text-sm"><span className="mb-1 block font-medium">Kampanya</span>
        <select className={field} value={kampanyaId} onChange={event => { setSecilen(event.target.value); setDurum('loading') }}>
          {kampanyalar.length > 1 && <option value="">Tüm kampanyalar</option>}
          {kampanyalar.map(kampanya => <option key={kampanya.id} value={kampanya.id}>{kampanya.ad} ({kampanya.kod})</option>)}
        </select></label>
      <label className="block min-w-0 text-sm"><span className="mb-1 block font-medium">Adet</span><input className={field} type="number" inputMode="numeric" min={1} max={100} required value={adet} onChange={event => setAdet(event.target.value)} /></label>
      <button type="submit" disabled={mesgul || !kampanyaId} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-white disabled:opacity-50"><Plus className="h-5 w-5" aria-hidden="true" />Kod üret</button>
    </form>

    <section className="min-w-0 rounded-xl border border-gray-200 bg-white" aria-labelledby="kod-listesi">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 p-4">
        <h2 id="kod-listesi" className="text-base font-semibold">Kodlar {durum === 'ready' && <span className="font-normal text-gray-600">· {bos.length} kullanılabilir, {kodlar.length - bos.length} kullanılmış</span>}</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={!bos.length} onClick={() => void kopyala(bos.map(kod => kod.kod).join('\n'), `${bos.length} kod kopyalandı`)}><Copy className="h-4 w-4" aria-hidden="true" />Kullanılabilirleri kopyala</button>
          <button type="button" className={button} onClick={() => void yukle()} aria-label="Kod listesini yenile"><RefreshCw className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      </div>
      {durum === 'loading' ? <p role="status" className="p-5 text-sm">Kodlar yükleniyor…</p>
        : durum === 'error' ? <p role="alert" className="p-5 text-sm text-red-700">Kodlar yüklenemedi. <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => void yukle()}>Tekrar dene</button></p>
        : !kodlar.length ? <p className="p-5 text-sm text-gray-600">Henüz kod üretilmedi.</p>
        : <ul className="divide-y divide-gray-200">{kodlar.map(kod => {
          const odendi = ['odendi', 'onaylandi', 'tamamlandi'].includes(kod.siparis?.odeme_durumu || '')
          return <li key={kod.id} className="flex min-w-0 flex-wrap items-center gap-2 p-3 sm:px-4">
            <span className="min-w-0 flex-1 basis-48"><b className="block break-all font-mono text-sm">{kod.kod}</b>
              <small className="block break-words text-gray-600">{kampanyalar.find(row => row.id === kod.kampanya_id)?.ad || 'Herkese açık kampanya'} · {new Date(kod.created_at).toLocaleDateString('tr-TR')}{kod.siparis && ` · Sipariş ${kod.siparis.siparis_no}`}</small></span>
            <span className={`rounded-full px-2 py-1 text-xs ${!kod.kullanildi ? 'bg-green-100 text-green-800' : odendi || !kod.siparis ? 'bg-gray-100 text-gray-700' : 'bg-amber-100 text-amber-900'}`}>{!kod.kullanildi ? 'Kullanılabilir' : odendi || !kod.siparis ? 'Kullanıldı' : 'Ödeme bekleyen siparişte'}</span>
            <span className="flex gap-2"><button type="button" className={button} onClick={() => void kopyala(kod.kod, 'Kod kopyalandı')} aria-label={`${kod.kod} kodunu kopyala`}><Copy className="h-4 w-4" aria-hidden="true" /></button>
            {!kod.kullanildi && <button type="button" className={`${button} text-red-700`} disabled={mesgul} onClick={() => void sil(kod)} aria-label={`${kod.kod} kodunu sil`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}</span>
          </li>
        })}</ul>}
      {kodlar.length === LISTE_SINIRI && <p className="border-t border-gray-200 p-4 text-sm text-gray-600">Son {LISTE_SINIRI} kod gösteriliyor.</p>}
    </section>
  </div>
}
