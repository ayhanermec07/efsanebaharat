import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import toast from 'react-hot-toast'
import { loadBayiSatislari, type BayiSatisOzeti } from '../../lib/bayi-satis'
import { formatPrice } from '../../lib/currency'
import { dealerSalesCsv } from '../../lib/dealer-sales-csv'
import { supabase } from '../../lib/supabase'

type Bayi = { id: string; bayii_kodu: string; bayi_adi: string; aktif: boolean }
const GOSTERILEN = 200
const field = 'min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'
const button = 'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm disabled:opacity-50'
const gun = (value: string) => new Date(value).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })

export default function AdminBayiSatislari() {
  const [bayiler, setBayiler] = useState<Bayi[]>([])
  const [bayiId, setBayiId] = useState('')
  const [baslangic, setBaslangic] = useState('')
  const [bitis, setBitis] = useState('')
  const [ozet, setOzet] = useState<BayiSatisOzeti | null>(null)
  const [durum, setDurum] = useState<'loading' | 'ready' | 'error'>('loading')
  const istek = useRef(0)

  useEffect(() => {
    void supabase.from('bayiler').select('id, bayii_kodu, bayi_adi, aktif').order('bayi_adi').then(({ data, error }) => {
      if (error) toast.error('Bayi listesi yüklenemedi')
      setBayiler(data || [])
    })
  }, [])
  const yukle = useCallback(async () => {
    const sira = ++istek.current
    setDurum('loading')
    try {
      const sonuc = await loadBayiSatislari({ bayiId, baslangic, bitis })
      if (sira !== istek.current) return
      setOzet(sonuc)
      setDurum('ready')
    } catch (error) {
      console.error('Bayi satışları yüklenemedi:', error)
      if (sira === istek.current) setDurum('error')
    }
  }, [bayiId, baslangic, bitis])
  useEffect(() => { void yukle() }, [yukle])

  function indir() {
    if (!ozet?.satislar.length) return
    const url = URL.createObjectURL(new Blob([dealerSalesCsv(ozet.satislar)], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `bayi-satislari-${new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const satislar = ozet?.satislar || []
  return <div className="grid min-w-0 gap-4">
    <div><h1>Bayi Satışları</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">Bayilerin kendi hesabıyla verdiği, ödemesi tamamlanan siparişler. İptal edilen ve ödemesi beklenen siparişler sayılmaz.</p></div>

    <section className="grid gap-3 rounded-lg bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4" aria-label="Filtreler">
      <label className="block min-w-0 text-sm"><span className="mb-1 block font-medium">Bayi</span><select className={field} value={bayiId} onChange={event => setBayiId(event.target.value)}>
        <option value="">Tüm bayiler</option>{bayiler.map(bayi => <option key={bayi.id} value={bayi.id}>{bayi.bayi_adi} ({bayi.bayii_kodu}){!bayi.aktif && ' · pasif'}</option>)}</select></label>
      <label className="block min-w-0 text-sm"><span className="mb-1 block font-medium">İlk gün</span><input type="date" className={field} value={baslangic} max={bitis || undefined} onChange={event => setBaslangic(event.target.value)} /></label>
      <label className="block min-w-0 text-sm"><span className="mb-1 block font-medium">Son gün (dahil)</span><input type="date" className={field} value={bitis} min={baslangic || undefined} onChange={event => setBitis(event.target.value)} /></label>
      <div className="flex items-end gap-2">
        <button type="button" className={`${button} border border-gray-300`} onClick={() => { setBayiId(''); setBaslangic(''); setBitis('') }}><RotateCcw className="h-4 w-4" aria-hidden="true" />Sıfırla</button>
        <button type="button" className={`${button} bg-brand text-white`} disabled={durum !== 'ready' || !satislar.length} onClick={indir}><Download className="h-4 w-4" aria-hidden="true" />CSV indir</button>
      </div>
    </section>

    {durum === 'loading' ? <div role="status" className="rounded-lg bg-white p-5 shadow-sm">Satışlar yükleniyor…</div>
      : durum === 'error' || !ozet ? <div role="alert" className="rounded-lg bg-white p-5 text-red-700 shadow-sm">Satışlar yüklenemedi. <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => void yukle()}>Tekrar dene</button></div>
      : <>
        <dl className="grid gap-3 sm:grid-cols-3">
          {[['Toplam satış', formatPrice(Number(ozet.toplam_tutar))], ['Sipariş', String(ozet.siparis_sayisi)], ['Ortalama sipariş', ozet.siparis_sayisi ? formatPrice(Number(ozet.toplam_tutar) / ozet.siparis_sayisi) : '-']].map(([name, value]) =>
            <div key={name} className="min-w-0 rounded-lg bg-white p-4 shadow-sm"><dt className="text-sm text-gray-600">{name}</dt><dd className="mt-1 break-words text-xl font-bold">{value}</dd></div>)}
        </dl>
        {!satislar.length ? <p className="rounded-lg bg-white p-5 text-sm text-gray-600 shadow-sm">{bayiId || baslangic || bitis ? 'Seçilen filtrelere uyan satış yok.' : 'Henüz ödemesi tamamlanmış bayi siparişi yok.'}</p>
          : <div className="min-w-0 overflow-x-auto rounded-lg bg-white shadow-sm" role="region" aria-label="Bayi siparişleri" tabIndex={0}><table className="w-full min-w-[640px] text-sm">
            <thead className="bg-gray-50 text-left"><tr>{['Tarih', 'Bayi', 'Sipariş no', 'Ürün çeşidi', 'Toplam tutar'].map((name, index) => <th key={name} scope="col" className={`px-4 py-3 font-medium ${index > 2 ? 'text-right' : ''}`}>{name}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-200">{satislar.slice(0, GOSTERILEN).map(satis => <tr key={satis.siparis_id}>
              <td className="whitespace-nowrap px-4 py-3">{gun(satis.satis_tarihi)}</td>
              <td className="px-4 py-3">{satis.bayi_adi}<small className="block text-gray-600">{satis.bayii_kodu}</small></td>
              <td className="break-all px-4 py-3">{satis.siparis_no}</td>
              <td className="px-4 py-3 text-right">{satis.urun_cesidi}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">{formatPrice(Number(satis.toplam_tutar))}</td>
            </tr>)}</tbody></table></div>}
        {satislar.length > GOSTERILEN && <p className="text-sm text-gray-600">Son {GOSTERILEN} sipariş gösteriliyor. Toplamlar bütün siparişleri, CSV dosyası son {satislar.length} siparişi kapsar.</p>}
      </>}
  </div>
}
