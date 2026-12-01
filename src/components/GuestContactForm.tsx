import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import toast from 'react-hot-toast'
import { publicSupabase } from '../lib/supabase'
import { GUEST_CONTACT_TOPICS, GUEST_MESSAGE_MAX, validateGuestContact, type GuestContactErrors, type GuestContactForm as Form } from '../lib/contact-form'

const empty: Form = { ad: '', email: '', telefon: '', konu: GUEST_CONTACT_TOPICS[0], mesaj: '' }
const inputClass = 'w-full min-w-0 rounded-lg border px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:border-transparent'

// Girişsiz ziyaretçi formu. Mesaj sunucuda doğrulanır, yönetim paneline düşer ve
// işletmeye e-posta bildirimi gider. Yanıt ziyaretçinin e-postasına gönderilir.
export default function GuestContactForm({ onSent }: { onSent: () => void }) {
  const [form, setForm] = useState<Form>(empty)
  const [errors, setErrors] = useState<GuestContactErrors>({})
  const [website, setWebsite] = useState('')
  const [sending, setSending] = useState(false)

  const set = (key: keyof Form, value: string) => setForm(prev => ({ ...prev, [key]: value }))

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const found = validateGuestContact(form)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSending(true)
    try {
      const { data, error } = await publicSupabase.functions.invoke('iletisim-formu', { body: { ...form, website } })
      if (error) {
        const context = (error as { context?: unknown }).context
        const parsed = context instanceof Response ? await context.clone().json().catch(() => null) : null
        toast.error(parsed?.error?.message || 'Mesajınız gönderilemedi. Lütfen telefon veya WhatsApp ile ulaşın.')
        return
      }
      if (data?.ok) {
        setForm(empty)
        onSent()
      }
    } finally {
      setSending(false)
    }
  }

  const fieldError = (key: keyof Form) => errors[key]
    ? <p id={`misafir-${key}-hata`} className="mt-1 text-sm text-red-600">{errors[key]}</p>
    : null

  return (
    <div className="support-letter-form">
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="misafir-ad" className="mb-2 block text-sm font-medium text-gray-700">Adınız Soyadınız <span className="text-red-500">*</span></label>
            <input id="misafir-ad" value={form.ad} onChange={e => set('ad', e.target.value)} maxLength={80} autoComplete="name"
              aria-invalid={Boolean(errors.ad)} aria-describedby={errors.ad ? 'misafir-ad-hata' : undefined}
              className={`${inputClass} ${errors.ad ? 'border-red-500' : 'border-gray-300'}`} />
            {fieldError('ad')}
          </div>
          <div className="min-w-0">
            <label htmlFor="misafir-email" className="mb-2 block text-sm font-medium text-gray-700">E-posta <span className="text-red-500">*</span></label>
            <input id="misafir-email" type="email" value={form.email} onChange={e => set('email', e.target.value)} maxLength={254} autoComplete="email" inputMode="email"
              aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'misafir-email-hata' : undefined}
              className={`${inputClass} ${errors.email ? 'border-red-500' : 'border-gray-300'}`} />
            {fieldError('email')}
          </div>
          <div className="min-w-0">
            <label htmlFor="misafir-telefon" className="mb-2 block text-sm font-medium text-gray-700">Telefon (isteğe bağlı)</label>
            <input id="misafir-telefon" type="tel" value={form.telefon} onChange={e => set('telefon', e.target.value)} maxLength={20} autoComplete="tel" inputMode="tel"
              aria-invalid={Boolean(errors.telefon)} aria-describedby={errors.telefon ? 'misafir-telefon-hata' : undefined}
              className={`${inputClass} ${errors.telefon ? 'border-red-500' : 'border-gray-300'}`} />
            {fieldError('telefon')}
          </div>
          <div className="min-w-0">
            <label htmlFor="misafir-konu" className="mb-2 block text-sm font-medium text-gray-700">Konu <span className="text-red-500">*</span></label>
            <select id="misafir-konu" value={form.konu} onChange={e => set('konu', e.target.value)} className={`${inputClass} border-gray-300`}>
              {GUEST_CONTACT_TOPICS.map(konu => <option key={konu} value={konu}>{konu}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="misafir-mesaj" className="mb-2 block text-sm font-medium text-gray-700">Mesajınız <span className="text-red-500">*</span></label>
          <textarea id="misafir-mesaj" value={form.mesaj} onChange={e => set('mesaj', e.target.value)} maxLength={GUEST_MESSAGE_MAX}
            aria-invalid={Boolean(errors.mesaj)} aria-describedby={errors.mesaj ? 'misafir-mesaj-hata' : undefined}
            placeholder="Sorunuzu veya mesajınızı buraya yazın..."
            className={`${inputClass} min-h-[180px] resize-y ${errors.mesaj ? 'border-red-500' : 'border-gray-300'}`} />
          <div className="mt-1 flex items-start justify-between gap-3">
            <div className="min-w-0">{fieldError('mesaj')}</div>
            <p className="shrink-0 text-sm text-gray-500">{form.mesaj.length} / {GUEST_MESSAGE_MAX}</p>
          </div>
        </div>
        {/* Bal kabı: ekranda görünmez, botlar doldurur. */}
        <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
          <label htmlFor="misafir-website">Web siteniz</label>
          <input id="misafir-website" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
        </div>
        <p className="text-xs leading-5 text-gray-600">
          Bilgileriniz yalnız mesajınızı yanıtlamak için kullanılır. Ayrıntılar: <Link to="/kvkk" className="underline">KVKK Aydınlatma Metni</Link>.
        </p>
        <button type="submit" disabled={sending}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand px-6 py-3 font-medium text-white hover:bg-emerald-800 disabled:opacity-60">
          {sending
            ? <><span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" /><span>Gönderiliyor...</span></>
            : <><Send className="h-5 w-5" aria-hidden="true" /><span>Gönder</span></>}
        </button>
        <p className="text-center text-sm text-gray-600">
          Hesabınız varsa <Link to="/giris" state={{ from: '/bize-ulasin' }} className="font-medium underline">giriş yaparak</Link> mesajlarınızın yanıtını hesabınızdan da takip edebilirsiniz.
        </p>
      </form>
    </div>
  )
}
