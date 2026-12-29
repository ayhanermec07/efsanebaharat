import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import SellerInformation from '../components/SellerInformation'
import GuestContactForm from '../components/GuestContactForm'
import { supabase } from '../lib/supabase'
import { Check, MapPin, MessageCircle, Phone, Send } from 'lucide-react'
import { Banner } from '../components/Motif'
import { businessInfo } from '../lib/business-info'
import { useWhatsappNumber } from '../lib/whatsapp'
import { whatsappHref } from '../lib/contact-form'
import toast from 'react-hot-toast'

const KONULAR = [
  'Genel Sorular',
  'Sipariş Takibi',
  'İade/Değişim',
  'Teknik Destek',
  'Öneriler'
]

export default function BizeUlasin() {
  const { user, loading: authLoading } = useAuth()
  const whatsapp = useWhatsappNumber()
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  
  const [formData, setFormData] = useState({
    konu: KONULAR[0],
    soru_metni: ''
  })

  const [errors, setErrors] = useState({
    soru_metni: ''
  })

  function validateForm() {
    const newErrors = { soru_metni: '' }
    let isValid = true

    if (formData.soru_metni.trim().length < 10) {
      newErrors.soru_metni = 'Soru en az 10 karakter olmalıdır'
      isValid = false
    } else if (formData.soru_metni.trim().length > 1000) {
      newErrors.soru_metni = 'Soru en fazla 1000 karakter olabilir'
      isValid = false
    }

    setErrors(newErrors)
    return isValid
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    if (!validateForm()) {
      toast.error('Lütfen formu doğru şekilde doldurun')
      return
    }

    if (!user) {
      toast.error('Giriş yapmalısınız')
      return
    }

    setLoading(true)

    try {
      const { error } = await supabase
        .from('sorular')
        .insert([{
          kullanici_id: user.id,
          konu: formData.konu,
          soru_metni: formData.soru_metni.trim(),
          durum: 'beklemede'
        }])

      if (error) throw error

      setSuccess(true)
      setFormData({
        konu: KONULAR[0],
        soru_metni: ''
      })
      toast.success('Sorunuz başarıyla gönderildi')

    } catch (error: unknown) {
      console.error('Soru gönderme hatası:', error)
      toast.error('Mesajınız gönderilemedi. Lütfen tekrar deneyin.')
    } finally {
      setLoading(false)
    }
  }

  const eksik = 10 - formData.soru_metni.trim().length

  return <section className="wrap blockSpace">
    <Banner title="Bize ulaşın" />
    <p className="lead text-center">Sorularınızı, önerilerinizi veya sorunlarınızı bizimle paylaşın.</p>
    <div className="contactGrid">
      <div className="sandBox min-w-0">
        {authLoading ? <p role="status">Yükleniyor…</p> : success ? <div role="status" className="result text-center">
          <span className="circle ok"><Check size={34} aria-hidden="true" /></span>
          <h2>Mesajınız bize ulaştı</h2>
          <p>Bizimle paylaştığınız için teşekkür ederiz. {user ? 'Yanıtı Hesabım → Sorularım bölümünde görebilirsiniz.' : 'Yanıtımızı yazdığınız e-posta adresine göndereceğiz.'}</p>
          <button type="button" onClick={() => setSuccess(false)} className="button ghost mt-6">Yeni mesaj yaz</button>
        </div> : !user ? <GuestContactForm onSent={() => setSuccess(true)} /> : <form onSubmit={handleSubmit} className="form">
          <h2 className="sub">Bize yazın</h2>
          <label>Konu<select id="iletisim-konu" value={formData.konu} onChange={event => setFormData({ ...formData, konu: event.target.value })} required>
            {KONULAR.map(konu => <option key={konu} value={konu}>{konu}</option>)}
          </select></label>
          <label>Sorunuz veya mesajınız<textarea id="iletisim-mesaj" rows={6} aria-invalid={Boolean(errors.soru_metni)} aria-describedby={errors.soru_metni ? 'iletisim-mesaj-hata' : undefined}
            value={formData.soru_metni} onChange={event => setFormData({ ...formData, soru_metni: event.target.value })} placeholder="Mesajınızı buraya yazın" minLength={10} maxLength={1000} required /></label>
          <div className="flex items-start justify-between gap-3">
            <span className="hint">{eksik > 0 ? `En az ${eksik} karakter daha yazın.` : 'Göndermeye hazır.'}</span><span className="hint">{formData.soru_metni.length} / 1000</span>
          </div>
          {errors.soru_metni && <p id="iletisim-mesaj-hata" className="error">{errors.soru_metni}</p>}
          <button type="submit" disabled={loading || eksik > 0} aria-busy={loading} className="button w-full"><Send size={18} aria-hidden="true" />{loading ? 'Gönderiliyor…' : 'Gönder'}</button>
        </form>}
      </div>
      <section aria-label="İşletme ve iletişim bilgileri" className="contactCards min-w-0">
        <a href={businessInfo.phoneHref}><Phone aria-hidden="true" /><span><b>Hemen arayın</b>{businessInfo.phone}</span></a>
        {whatsapp && <a href={whatsappHref(whatsapp)} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" /><span><b>WhatsApp</b>Mesaj gönderin</span></a>}
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(businessInfo.address)}`} target="_blank" rel="noopener noreferrer"><MapPin aria-hidden="true" /><span><b>Haritada aç</b>{businessInfo.address}</span></a>
        <div className="order"><SellerInformation variant="contact" /></div>
      </section>
    </div>
  </section>
}
