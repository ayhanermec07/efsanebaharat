import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, FileText, Store, User, UserPlus } from 'lucide-react'
import AuthBox, { PasswordField } from '../components/AuthBox'
import { useAuth } from '../contexts/AuthContext'
import { CUSTOMER_PASSWORD_HINT, isValidCustomerPassword } from '../lib/password-policy'

export default function Kayit() {
  const [formData, setFormData] = useState({
    ad: '', soyad: '', telefon: '', email: '', adres: '', basvuru_tipi: 'musteri', password: '', passwordConfirmation: ''
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const { signUp } = useAuth()

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (!isValidCustomerPassword(formData.password)) return setError(CUSTOMER_PASSWORD_HINT)
    if (formData.password !== formData.passwordConfirmation) return setError('Şifre ve şifre tekrarı aynı olmalıdır.')

    setLoading(true)
    try {
      const result = await signUp(formData.email.trim(), formData.password, formData)
      if (result.error) {
        if (result.error.code === 'user_already_exists' || /already registered|already been registered/i.test(result.error.message)) {
          setSubmitted(true)
          return
        }
        throw result.error
      }
      if (!result.data?.user || !result.data.user.identities?.length) {
        setSubmitted(true)
        return
      }
      setSubmitted(true)
    } catch (err) {
      console.error('Kayıt hatası:', err)
      setError('Kayıt işlemi tamamlanamadı. Lütfen tekrar deneyin veya şifrenizi sıfırlayın.')
    } finally {
      setLoading(false)
    }
  }

  function handleChange(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setFormData((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  if (submitted) return <AuthBox icon={Check} title="Kayıt talebiniz alındı" lead={formData.basvuru_tipi === 'musteri' ? 'Yeni perakende hesapları hemen kullanılabilir. Bu adresle hesabınız varsa giriş yapabilirsiniz.' : 'Yeni bayi ve XML müşteri başvuruları yönetici onayından sonra kullanılabilir. Bu adresle hesabınız varsa giriş yapabilirsiniz.'}>
    <Link to="/giris" className="button w-full">Giriş sayfasına git</Link>
    <Link to="/sifre-sifirla" className="more mt-3 justify-center">Şifremi sıfırla</Link>
  </AuthBox>

  return <AuthBox icon={UserPlus} wide title="Kayıt ol" lead="Perakende hesabınız hemen açılır. Bayi ve XML müşteri başvuruları yönetici onayına gönderilir.">
    {error && <div role="alert" className="notice bad mb-4"><span>{error}</span></div>}
    <form onSubmit={handleSubmit} className="form">
      <div className="choices three" role="radiogroup" aria-label="Hesap türü">{TYPES.map(({ id, name, note, icon: Icon }) => <label key={id} className={`choice ${formData.basvuru_tipi === id ? 'on' : ''}`}>
        <input type="radio" name="basvuru_tipi" value={id} checked={formData.basvuru_tipi === id} onChange={handleChange} /><Icon size={21} aria-hidden="true" /><span><b>{name}</b><small>{note}</small></span>
      </label>)}</div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>Ad<input name="ad" value={formData.ad} onChange={handleChange} required autoComplete="given-name" /></label>
        <label>Soyad<input name="soyad" value={formData.soyad} onChange={handleChange} required autoComplete="family-name" /></label>
        <label>Telefon numarası<input name="telefon" type="tel" value={formData.telefon} onChange={handleChange} required autoComplete="tel" /></label>
        <label>E-posta adresi<input name="email" type="email" value={formData.email} onChange={handleChange} required autoComplete="email" /></label>
        <label className="sm:col-span-2">Adres (isteğe bağlı)<textarea name="adres" value={formData.adres} onChange={handleChange} rows={3} autoComplete="street-address" /></label>
        <PasswordField label="Şifre" name="password" value={formData.password} onChange={handleChange} required minLength={8} autoComplete="new-password" />
        <PasswordField label="Şifre tekrarı" name="passwordConfirmation" value={formData.passwordConfirmation} onChange={handleChange} required minLength={8} autoComplete="new-password" />
      </div>
      <p className="hint">{CUSTOMER_PASSWORD_HINT}</p>
      <button type="submit" disabled={loading} aria-busy={loading} className="button w-full">{loading ? 'Kayıt yapılıyor…' : 'Kayıt ol'}<ArrowRight size={19} aria-hidden="true" /></button>
    </form>
    <p className="dealer"><User size={18} aria-hidden="true" /><span>Zaten hesabınız var mı? <Link to="/giris" className="link">Giriş yapın</Link></span></p>
  </AuthBox>
}

const TYPES = [
  { id: 'musteri', name: 'Perakende', note: 'Hemen aktif', icon: User },
  { id: 'bayi', name: 'Bayi', note: 'Yönetici onaylı', icon: Store },
  { id: 'xml_musteri', name: 'XML müşteri', note: 'Yönetici onaylı', icon: FileText },
]
