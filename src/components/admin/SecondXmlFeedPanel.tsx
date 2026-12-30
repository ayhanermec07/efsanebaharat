import { useState } from 'react'
import { CheckCircle, Copy, Download, Eye, KeyRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { parseSecondListPercent } from '../../lib/second-xml-list'
import { copyToClipboard, generateSecureToken } from '../../utils/xmlGenerator'

interface Props {
  settings: { id: string; ikinci_xml_token?: string | null; ikinci_xml_yuzde?: number | string | null }
  selectedCount: number
  onSaved: (settings: any) => void
}

// 1. linkle aynı ürünler, toptan fiyat + yüzde. Yüzde boşsa link kapalıdır.
export default function SecondXmlFeedPanel({ settings, selectedCount, onSaved }: Props) {
  const saved = settings.ikinci_xml_yuzde == null ? '' : String(Number(settings.ikinci_xml_yuzde)).replace('.', ',')
  const [percent, setPercent] = useState(saved)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [check, setCheck] = useState<{ ok: boolean; message: string } | null>(null)
  const url = saved && settings.ikinci_xml_token
    ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/bayi-xml-feed?token=${encodeURIComponent(settings.ikinci_xml_token)}`
    : null

  async function save(values: Record<string, unknown>, message: string) {
    setSaving(true)
    const { data, error: saveError } = await supabase.from('bayi_xml_settings')
      .update({ ...values, updated_at: new Date().toISOString() }).eq('id', settings.id).select().maybeSingle()
    setSaving(false)
    if (saveError || !data) {
      console.error('2. XML linki kaydedilemedi:', saveError)
      toast.error('2. XML linki kaydedilemedi')
      return
    }
    setCheck(null)
    onSaved(data)
    toast.success(message)
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const { value, error: inputError } = parseSecondListPercent(percent)
    setError(inputError || '')
    if (value === undefined) return
    if (value === null && saved && !confirm('Yüzde boş. 2. link kapanacak ve 2. listedeki müşteriler sitede fiyat göremeyecek. Devam edilsin mi?')) return
    await save({ ikinci_xml_yuzde: value, ikinci_xml_token: settings.ikinci_xml_token || generateSecureToken() },
      value === null ? '2. XML linki kapatıldı' : `2. XML linki toptan + %${String(value).replace('.', ',')} fiyatla yayında`)
  }

  async function handleRenew() {
    if (!confirm('2. linkin adresi değişecek; eski adresi kullanan müşteriler XML alamayacak. 1. link değişmez. Devam edilsin mi?')) return
    await save({ ikinci_xml_token: generateSecureToken() }, '2. linkin adresi yenilendi')
  }

  async function handleCheck() {
    if (!url) return
    try {
      const response = await fetch(url, { cache: 'no-store' })
      const xml = new DOMParser().parseFromString(await response.text(), 'application/xml')
      if (!response.ok || xml.getElementsByTagName('parsererror').length) throw new Error()
      const count = xml.getElementsByTagName('Product').length
      setCheck({ ok: count === selectedCount, message: `2. linkte şu an ${count} ürün var (seçili: ${selectedCount}).` })
    } catch {
      setCheck({ ok: false, message: '2. linkten XML alınamadı.' })
    }
  }

  const button = 'inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 transition disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <section aria-labelledby="ikinci-xml-baslik" className="bg-white rounded-lg shadow-sm p-6 mb-6 border border-gray-200">
      <h2 id="ikinci-xml-baslik" className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
        <Download className="w-5 h-5 shrink-0 text-orange-600" /> 2. XML Linki (toptan + %)
      </h2>
      <p className="text-sm text-gray-600 mb-4">
        1. linkle aynı ürünler, yazdığınız yüzde eklenmiş fiyatla gider. 2. listedeki XML müşterileri sitede de bu fiyatı görür. Yüzde boşsa link kapalıdır.
      </p>

      <form onSubmit={handleSubmit} className="mb-4" noValidate>
        <label htmlFor="ikinci-xml-yuzde" className="block text-sm font-medium text-gray-700 mb-2">Toptan fiyata eklenecek yüzde</label>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-32">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-500">%</span>
            <input id="ikinci-xml-yuzde" inputMode="decimal" value={percent} placeholder="10" disabled={saving}
              onChange={(event) => { setPercent(event.target.value); setError('') }}
              aria-invalid={Boolean(error)} aria-describedby={error ? 'ikinci-xml-hata' : undefined}
              className={`min-h-11 w-full rounded-lg border py-2 pl-8 pr-3 focus:ring-2 focus:ring-emerald-700 ${error ? 'border-red-500' : 'border-gray-300'}`} />
          </div>
          <button type="submit" disabled={saving || percent.trim() === saved} className={`${button} bg-brand text-white hover:bg-emerald-800`}>
            {saving ? 'Kaydediliyor…' : 'Kaydet'}
          </button>
          {saved && <span className="text-sm text-gray-600">Örnek: 100,00 TL → {(100 + Number(settings.ikinci_xml_yuzde)).toFixed(2).replace('.', ',')} TL</span>}
        </div>
        {error && <p id="ikinci-xml-hata" role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      </form>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full min-w-0 truncate rounded-lg border border-gray-200 bg-gray-100 px-4 py-3 font-mono text-sm text-gray-700 lg:w-auto lg:flex-1" title={url || undefined}>
          {url || 'Link kapalı: yüzde yazıp kaydedin'}
        </div>
        <button type="button" disabled={!url} onClick={async () => { if (url && await copyToClipboard(url)) toast.success('2. XML linki kopyalandı!') }} className={`${button} bg-gray-800 text-white hover:bg-gray-900`}>
          <Copy className="w-4 h-4" /> Kopyala
        </button>
        <button type="button" disabled={!url} onClick={() => url && window.open(url, '_blank', 'noopener,noreferrer')} className={`${button} bg-brand text-white hover:bg-emerald-800`}>
          <Eye className="w-4 h-4" /> Aç
        </button>
        <button type="button" disabled={!url} onClick={() => void handleCheck()} className={`${button} border border-gray-300 text-gray-800 hover:bg-gray-50`}>
          <CheckCircle className="w-4 h-4" /> Kontrol et
        </button>
        <button type="button" disabled={!url || saving} onClick={() => void handleRenew()} className={`${button} border border-gray-300 text-gray-800 hover:bg-gray-50`}>
          <KeyRound className="w-4 h-4" /> Adresi yenile
        </button>
      </div>
      {check && <p role="status" className={`mt-3 text-sm ${check.ok ? 'text-green-700' : 'text-amber-700'}`}>{check.message}</p>}
    </section>
  )
}
