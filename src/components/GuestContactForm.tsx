import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import toast from 'react-hot-toast'
import { publicSupabase } from '../lib/supabase'
import { GUEST_CONTACT_TOPICS, GUEST_MESSAGE_MAX, validateGuestContact, type GuestContactErrors, type GuestContactForm as Form } from '../lib/contact-form'

const empty: Form = { ad: '', email: '', telefon: '', konu: GUEST_CONTACT_TOPICS[0], mesaj: '' }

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

  const field = (key: keyof Form) => ({ id: `misafir-${key}`, value: form[key], 'aria-invalid': Boolean(errors[key]), 'aria-describedby': errors[key] ? `misafir-${key}-hata` : undefined })
  const fieldError = (key: keyof Form) => errors[key] ? <span id={`misafir-${key}-hata`} className="error">{errors[key]}</span> : null

  return <form onSubmit={submit} className="form" noValidate>
    <h2 className="sub">Bize yazın</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Adınız soyadınız<input {...field('ad')} onChange={e => set('ad', e.target.value)} maxLength={80} autoComplete="name" />{fieldError('ad')}</label>
      <label>E-posta<input type="email" {...field('email')} onChange={e => set('email', e.target.value)} maxLength={254} autoComplete="email" inputMode="email" />{fieldError('email')}</label>
      <label>Telefon (isteğe bağlı)<input type="tel" {...field('telefon')} onChange={e => set('telefon', e.target.value)} maxLength={20} autoComplete="tel" inputMode="tel" />{fieldError('telefon')}</label>
      <label>Konu<select id="misafir-konu" value={form.konu} onChange={e => set('konu', e.target.value)}>{GUEST_CONTACT_TOPICS.map(konu => <option key={konu} value={konu}>{konu}</option>)}</select></label>
    </div>
    <label>Mesajınız<textarea rows={6} {...field('mesaj')} onChange={e => set('mesaj', e.target.value)} maxLength={GUEST_MESSAGE_MAX} placeholder="Mesajınızı buraya yazın" />{fieldError('mesaj')}<span className="hint text-right">{form.mesaj.length} / {GUEST_MESSAGE_MAX}</span></label>
    {/* Bal kabı: ekranda görünmez, botlar doldurur. */}
    <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
      <label htmlFor="misafir-website">Web siteniz</label>
      <input id="misafir-website" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
    </div>
    <p className="hint">Bilgileriniz yalnız mesajınızı yanıtlamak için kullanılır. Ayrıntılar: <Link to="/kvkk" className="link">KVKK Aydınlatma Metni</Link>.</p>
    <button type="submit" disabled={sending} aria-busy={sending} className="button w-full"><Send size={18} aria-hidden="true" />{sending ? 'Gönderiliyor…' : 'Gönder'}</button>
    <p className="hint">Hesabınız varsa <Link to="/giris" state={{ from: '/bize-ulasin' }} className="link">giriş yaparak</Link> yanıtı hesabınızdan da takip edebilirsiniz.</p>
  </form>
}
