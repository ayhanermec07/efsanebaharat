import { useCallback, useEffect, useState } from 'react'
import { Check, CheckCheck, Mail, Phone, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'

type Mesaj = {
  id: string
  ad: string
  email: string
  telefon: string | null
  konu: string
  mesaj: string
  durum: 'yeni' | 'okundu' | 'yanitlandi'
  bildirim: string
  created_at: string
}

const DURUM: Record<Mesaj['durum'], { label: string; className: string }> = {
  yeni: { label: 'Yeni', className: 'bg-orange-100 text-orange-800' },
  okundu: { label: 'Okundu', className: 'bg-gray-100 text-gray-700' },
  yanitlandi: { label: 'Yanıtlandı', className: 'bg-green-100 text-green-800' },
}

// Girişsiz iletişim formundan gelen ziyaretçi mesajları. Yanıt e-postayla verilir.
export default function ZiyaretciMesajlari() {
  const [mesajlar, setMesajlar] = useState<Mesaj[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const yukle = useCallback(async () => {
    setLoading(true)
    const { data, error: hata } = await supabase.from('iletisim_mesajlari')
      .select('id, ad, email, telefon, konu, mesaj, durum, bildirim, created_at')
      .order('created_at', { ascending: false })
      .limit(50)
    setError(Boolean(hata))
    setMesajlar((data || []) as Mesaj[])
    setLoading(false)
  }, [])

  useEffect(() => { void yukle() }, [yukle])

  async function durumYap(id: string, durum: Mesaj['durum']) {
    const { error: hata } = await supabase.from('iletisim_mesajlari').update({ durum, updated_at: new Date().toISOString() }).eq('id', id)
    if (hata) { toast.error('Durum güncellenemedi: ' + hata.message); return }
    setMesajlar(prev => prev.map(m => m.id === id ? { ...m, durum } : m))
  }

  const yeniSayisi = mesajlar.filter(m => m.durum === 'yeni').length

  return (
    <details className="mb-6 rounded-lg border border-gray-200 bg-white" open={yeniSayisi > 0}>
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-2 font-semibold text-gray-900">
        <Mail className="h-5 w-5 text-brand" aria-hidden="true" />
        <span>Ziyaretçi mesajları (iletişim formu)</span>
        {yeniSayisi > 0 && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs text-orange-800">{yeniSayisi} yeni</span>}
      </summary>
      <div className="space-y-3 border-t p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
          <span>Üye olmadan yazan ziyaretçiler. Yanıtınızı e-postayla gönderin.</span>
          <button type="button" onClick={() => void yukle()} className="inline-flex min-h-10 items-center gap-1 rounded-lg border px-3">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Yenile
          </button>
        </div>
        {loading ? <p className="text-sm text-gray-600">Yükleniyor...</p>
          : error ? <p className="text-sm text-red-700">Mesajlar yüklenemedi.</p>
            : mesajlar.length === 0 ? <p className="text-sm text-gray-600">Henüz ziyaretçi mesajı yok.</p>
              : mesajlar.map(m => (
                <article key={m.id} className={`min-w-0 rounded-lg border p-4 ${m.durum === 'yeni' ? 'border-orange-300 bg-orange-50' : 'border-gray-200'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${DURUM[m.durum].className}`}>{DURUM[m.durum].label}</span>
                    <span className="text-xs text-gray-500">{new Date(m.created_at).toLocaleString('tr-TR')}</span>
                    <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">{m.konu}</span>
                    {m.bildirim === 'hata' && <span className="text-xs text-red-700">E-posta bildirimi gönderilemedi</span>}
                  </div>
                  <p className="mt-2 break-words font-medium text-gray-900">{m.ad}</p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-800">{m.mesaj}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={`mailto:${m.email}?subject=${encodeURIComponent('Efsane Baharat: ' + m.konu)}`}
                      onClick={() => { if (m.durum !== 'yanitlandi') void durumYap(m.id, 'yanitlandi') }}
                      className="inline-flex min-h-10 min-w-0 items-center gap-1 rounded-lg bg-brand px-3 text-sm text-white">
                      <Mail className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="truncate">{m.email}</span>
                    </a>
                    {m.telefon && <a href={`tel:${m.telefon.replace(/[^0-9+]/g, '')}`} className="inline-flex min-h-10 items-center gap-1 rounded-lg border px-3 text-sm">
                      <Phone className="h-4 w-4" aria-hidden="true" /> {m.telefon}
                    </a>}
                    {m.durum === 'yeni' && <button type="button" onClick={() => void durumYap(m.id, 'okundu')} className="inline-flex min-h-10 items-center gap-1 rounded-lg border px-3 text-sm">
                      <Check className="h-4 w-4" aria-hidden="true" /> Okundu
                    </button>}
                    {m.durum !== 'yanitlandi' && <button type="button" onClick={() => void durumYap(m.id, 'yanitlandi')} className="inline-flex min-h-10 items-center gap-1 rounded-lg border px-3 text-sm">
                      <CheckCheck className="h-4 w-4" aria-hidden="true" /> Yanıtlandı
                    </button>}
                  </div>
                </article>
              ))}
      </div>
    </details>
  )
}
