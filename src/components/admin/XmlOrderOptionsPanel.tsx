import { useEffect, useState } from 'react'
import { Plus, Save, ShoppingBag, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { CARRIER_CATALOG } from '../../lib/xml-order'
import XmlLogo from '../XmlLogo'

// XML müşteri siparişindeki platform/kargo listesi, koruyucu ambalaj ücreti ve dropshipping bedeli.
// commerce_configuration.xml_order_options satırını yalnız admin günceller (RLS); sunucu
// siparişte bu listeyi izin listesi olarak kullanır.

type Platform = { id: string; label: string; active: boolean; pdf_required: boolean }
type Carrier = { id: string; label: string; active: boolean }
type Options = { packaging_fee: number; dropshipping_fee?: number; platforms: Platform[]; carriers: Carrier[] }

const slug = (label: string) => label.toLocaleLowerCase('tr-TR').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)

export default function XmlOrderOptionsPanel() {
  const [options, setOptions] = useState<Options | null>(null)
  const [saving, setSaving] = useState(false)
  const [newPlatform, setNewPlatform] = useState('')
  const [newCarrier, setNewCarrier] = useState('')

  useEffect(() => {
    let active = true
    supabase.from('commerce_configuration').select('xml_order_options').eq('id', true).maybeSingle().then(({ data, error }) => {
      if (!active) return
      if (error || !data?.xml_order_options) toast.error('XML sipariş ayarları yüklenemedi')
      else setOptions(data.xml_order_options)
    })
    return () => { active = false }
  }, [])

  if (!options) return null

  const patchPlatform = (index: number, patch: Partial<Platform>) => setOptions({ ...options, platforms: options.platforms.map((entry, i) => i === index ? { ...entry, ...patch } : entry) })
  const patchCarrier = (index: number, patch: Partial<Carrier>) => setOptions({ ...options, carriers: options.carriers.map((entry, i) => i === index ? { ...entry, ...patch } : entry) })
  function addPlatform(label: string) {
    const clean = label.trim(); const id = slug(clean)
    if (!options || !clean || !id) return
    if (options.platforms.some((entry) => entry.id === id)) return toast.error('Bu ad zaten listede')
    setOptions({ ...options, platforms: [...options.platforms, { id, label: clean, active: true, pdf_required: false }] }); setNewPlatform('')
  }
  function addCarrier(id: string) {
    const entry = CARRIER_CATALOG.find((carrier) => carrier.id === id)
    if (!options || !entry || options.carriers.some((carrier) => carrier.id === id)) return
    setOptions({ ...options, carriers: [...options.carriers, { ...entry, active: true }] }); setNewCarrier('')
  }
  const addableCarriers = CARRIER_CATALOG.filter((entry) => !options.carriers.some((carrier) => carrier.id === entry.id))
  async function save() {
    if (!options) return
    if (!options.platforms.some((entry) => entry.active) || !options.carriers.some((entry) => entry.active)) return toast.error('En az bir platform ve bir kargo açık olmalı')
    if (options.platforms.some((entry) => !entry.label.trim()) || options.carriers.some((entry) => !entry.label.trim())) return toast.error('Boş ad bırakmayın')
    setSaving(true)
    const { error } = await supabase.from('commerce_configuration').update({ xml_order_options: { ...options, packaging_fee: Math.round(Math.max(0, options.packaging_fee) * 100) / 100, dropshipping_fee: Math.round(Math.max(0, options.dropshipping_fee ?? 20) * 100) / 100 } }).eq('id', true)
    setSaving(false)
    if (error) toast.error('Kaydedilemedi: ' + error.message)
    else toast.success('XML sipariş ayarları kaydedildi')
  }

  return (
    <details className="mb-6 rounded-lg bg-white p-4 shadow-sm sm:p-6">
      <summary className="flex cursor-pointer items-center gap-2 text-lg font-semibold text-gray-900"><ShoppingBag className="h-5 w-5 text-orange-600" />XML müşteri sipariş seçenekleri</summary>
      <p className="mt-1 text-sm text-gray-500">XML müşterisinin sipariş formundaki platformlar, kargo firmaları, koruyucu ambalaj ücreti ve dropshipping bedeli. Kapalı seçenek müşteriye görünmez.</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 sm:max-w-xl">
        <div className="min-w-0"><label className="block"><span className="mb-1 block text-sm font-medium text-gray-700">Koruyucu ambalaj ücreti (₺ / ürün)</span><input type="number" min="0" max="1000" step="0.01" value={options.packaging_fee} onChange={(event) => setOptions({ ...options, packaging_fee: Number(event.target.value) || 0 })} className="min-h-10 w-full rounded-lg border border-gray-300 px-3 text-sm" /></label>
          <p className="mt-1 text-xs text-gray-500">0 yazarsanız ambalaj seçeneği gizlenir.</p></div>
        <div className="min-w-0"><label className="block"><span className="mb-1 block text-sm font-medium text-gray-700">Dropshipping bedeli (₺ / sipariş)</span><input type="number" min="0" max="1000" step="0.01" value={options.dropshipping_fee ?? 20} onChange={(event) => setOptions({ ...options, dropshipping_fee: Number(event.target.value) || 0 })} className="min-h-10 w-full rounded-lg border border-gray-300 px-3 text-sm" /></label>
          <p className="mt-1 text-xs text-gray-500">Her XML siparişinin toplamına bir kez eklenir. 0 yazarsanız alınmaz.</p></div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <section className="min-w-0">
          <h3 className="font-semibold text-gray-900">Platformlar</h3>
          <ul className="mt-2 space-y-2">
            {options.platforms.map((entry, index) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 p-2">
                <XmlLogo id={entry.id} label={entry.label} />
                <input value={entry.label} onChange={(event) => patchPlatform(index, { label: event.target.value })} maxLength={60} aria-label="Platform adı" className="min-h-10 min-w-0 flex-1 basis-36 rounded border border-gray-300 px-2 text-sm" />
                <label className="flex min-h-10 items-center gap-1.5 text-xs font-medium text-gray-700"><input type="checkbox" checked={entry.active} onChange={(event) => patchPlatform(index, { active: event.target.checked })} className="h-4 w-4" />Açık</label>
                <label className="flex min-h-10 items-center gap-1.5 text-xs font-medium text-gray-700"><input type="checkbox" checked={entry.pdf_required} onChange={(event) => patchPlatform(index, { pdf_required: event.target.checked })} className="h-4 w-4" />PDF zorunlu</label>
                {entry.id !== 'kendim' && <button type="button" onClick={() => setOptions({ ...options, platforms: options.platforms.filter((_, i) => i !== index) })} aria-label={`${entry.label} sil`} className="flex h-10 w-10 items-center justify-center rounded text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2"><input value={newPlatform} onChange={(event) => setNewPlatform(event.target.value)} maxLength={60} placeholder="Yeni platform adı" className="min-h-10 min-w-0 flex-1 rounded-lg border border-gray-300 px-3 text-sm" /><button type="button" onClick={() => addPlatform(newPlatform)} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-gray-300 px-3 text-sm font-medium"><Plus className="h-4 w-4" />Ekle</button></div>
        </section>

        <section className="min-w-0">
          <h3 className="font-semibold text-gray-900">Kargo firmaları</h3>
          <ul className="mt-2 space-y-2">
            {options.carriers.map((entry, index) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 p-2">
                <XmlLogo id={entry.id} label={entry.label} />
                <input value={entry.label} onChange={(event) => patchCarrier(index, { label: event.target.value })} maxLength={60} aria-label="Kargo firması adı" className="min-h-10 min-w-0 flex-1 basis-36 rounded border border-gray-300 px-2 text-sm" />
                <label className="flex min-h-10 items-center gap-1.5 text-xs font-medium text-gray-700"><input type="checkbox" checked={entry.active} onChange={(event) => patchCarrier(index, { active: event.target.checked })} className="h-4 w-4" />Açık</label>
                <button type="button" onClick={() => setOptions({ ...options, carriers: options.carriers.filter((_, i) => i !== index) })} aria-label={`${entry.label} sil`} className="flex h-10 w-10 items-center justify-center rounded text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          {addableCarriers.length > 0 && <div className="mt-2 flex gap-2"><select value={newCarrier} onChange={(event) => setNewCarrier(event.target.value)} aria-label="Eklenecek kargo firması" className="min-h-10 min-w-0 flex-1 rounded-lg border border-gray-300 px-3 text-sm"><option value="">Kargo firması seçin</option>{addableCarriers.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select><button type="button" disabled={!newCarrier} onClick={() => addCarrier(newCarrier)} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-gray-300 px-3 text-sm font-medium disabled:opacity-50"><Plus className="h-4 w-4" />Ekle</button></div>}
        </section>
      </div>

      <button type="button" onClick={() => void save()} disabled={saving} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"><Save className="h-4 w-4" />{saving ? 'Kaydediliyor...' : 'Kaydet'}</button>
    </details>
  )
}
