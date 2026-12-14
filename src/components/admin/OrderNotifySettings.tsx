import { useEffect, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Mail, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'

type Recipient = { id: string; email: string; aktif: boolean }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_RECIPIENTS = 10

// Yeni sipariş bildirim e-postalarının gideceği adresler (siparis_bildirim_alicilari).
export default function OrderNotifySettings() {
  const [rows, setRows] = useState<Recipient[] | null>(null)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    const { data, error } = await supabase.from('siparis_bildirim_alicilari').select('id,email,aktif').order('created_at')
    if (error) { toast.error('Bildirim adresleri alınamadı'); setRows([]) } else setRows(data as Recipient[])
  }
  useEffect(() => { void load() }, [])

  async function add(event: FormEvent) {
    event.preventDefault()
    const value = email.trim().toLowerCase()
    if (!EMAIL_PATTERN.test(value) || value.length > 254) { toast.error('Geçerli bir e-posta adresi yazın'); return }
    if (rows?.some(r => r.email === value)) { toast.error('Bu adres zaten listede'); return }
    setBusy(true)
    const { error } = await supabase.from('siparis_bildirim_alicilari').insert({ email: value })
    setBusy(false)
    if (error) { toast.error(error.message.includes('NOTIFY_RECIPIENT_LIMIT') ? `En çok ${MAX_RECIPIENTS} adres eklenebilir` : 'Adres eklenemedi'); return }
    setEmail('')
    toast.success('Adres eklendi')
    void load()
  }

  async function toggle(row: Recipient) {
    const { error } = await supabase.from('siparis_bildirim_alicilari').update({ aktif: !row.aktif }).eq('id', row.id)
    if (error) toast.error('Güncellenemedi')
    else setRows(list => list?.map(r => r.id === row.id ? { ...r, aktif: !r.aktif } : r) ?? null)
  }

  async function remove(row: Recipient) {
    if (!window.confirm(`${row.email} adresi silinsin mi?`)) return
    const { error } = await supabase.from('siparis_bildirim_alicilari').delete().eq('id', row.id)
    if (error) toast.error('Silinemedi')
    else { setRows(list => list?.filter(r => r.id !== row.id) ?? null); toast.success('Adres silindi') }
  }

  const activeCount = rows?.filter(r => r.aktif).length ?? 0
  return <div className="max-w-xl min-w-0 space-y-4">
    <h2 className="text-lg font-bold">Sipariş bildirim e-postaları</h2>
    <p className="text-sm text-gray-600">Siteye yeni bir sipariş geldiğinde (perakende, bayi veya XML müşterisi) aşağıdaki aktif adreslerin hepsine e-posta gönderilir.</p>

    <form onSubmit={event => void add(event)} className="flex flex-col gap-2 sm:flex-row">
      <label className="sr-only" htmlFor="notify-email">E-posta adresi</label>
      <input id="notify-email" type="email" inputMode="email" autoComplete="email" value={email} maxLength={254}
        onChange={event => setEmail(event.target.value)} placeholder="ornek@gmail.com"
        className="block w-full min-w-0 flex-1 rounded-lg border p-3" />
      <button type="submit" disabled={busy || (rows?.length ?? 0) >= MAX_RECIPIENTS}
        className="shop-btn-primary inline-flex min-h-11 items-center justify-center gap-2 disabled:opacity-50">
        <Plus className="h-4 w-4" />{busy ? 'Ekleniyor…' : 'Adres ekle'}
      </button>
    </form>

    {rows === null ? <p className="text-sm">Yükleniyor…</p> : rows.length === 0
      ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Henüz adres yok. Adres eklenene kadar sipariş bildirimi gönderilmez.</p>
      : <ul className="divide-y rounded-lg border">
        {rows.map(row => <li key={row.id} className="flex flex-wrap items-center gap-3 p-3">
          <Mail className={`h-4 w-4 shrink-0 ${row.aktif ? 'text-green-600' : 'text-gray-400'}`} />
          <span className={`min-w-0 flex-1 break-all text-sm ${row.aktif ? '' : 'text-gray-400 line-through'}`}>{row.email}</span>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={row.aktif} onChange={() => void toggle(row)} />Aktif
          </label>
          <button type="button" onClick={() => void remove(row)} aria-label={`${row.email} adresini sil`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-red-600 hover:bg-red-50">
            <Trash2 className="h-4 w-4" />
          </button>
        </li>)}
      </ul>}
    {rows && rows.length > 0 && activeCount === 0 && <p className="text-sm text-amber-700">Aktif adres yok; sipariş bildirimi gönderilmeyecek.</p>}
    <p className="text-xs text-gray-500">En çok {MAX_RECIPIENTS} adres. Bir adresi silmeden geçici olarak durdurmak için "Aktif" işaretini kaldırın.</p>
  </div>
}
