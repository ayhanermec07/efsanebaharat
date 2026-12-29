import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowRight, Award, LogIn } from 'lucide-react'
import AuthBox, { PasswordField } from '../components/AuthBox'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { loginDestination } from '../lib/login-redirect'

type GirisTipi = 'musteri' | 'bayi'

export default function Giris() {
  const [girisTipi, setGirisTipi] = useState<GirisTipi>('musteri')
  const [bayiiKodu, setBayiiKodu] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { signIn, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const normalizedEmail = email.trim().toLowerCase()

      if (girisTipi === 'bayi') {
        const normalizedBayiiKodu = bayiiKodu.trim().toUpperCase()
        if (!normalizedBayiiKodu) throw new Error('Bayii kodu giriniz')

        const result = await signIn(normalizedEmail, password)
        if (result.error) throw result.error

        const userId = result.data.user?.id
        if (!userId) throw new Error('Oturum başlatılamadı')

        const { data: bayiData, error: bayiError } = await supabase
          .from('bayiler')
          .select('*')
          .eq('kullanici_id', userId)
          .eq('bayii_kodu', normalizedBayiiKodu)
          .eq('email', normalizedEmail)
          .maybeSingle()

        if (bayiError) throw new Error('Bayi bilgileri kontrol edilemedi')
        if (!bayiData) {
          await signOut()
          throw new Error('Bayii kodu veya email hatalı. Lütfen bilgilerinizi kontrol edin.')
        }
        if (!bayiData.aktif) {
          await signOut()
          throw new Error('Bayi hesabı pasif durumda. Lütfen yönetici ile iletişime geçin.')
        }

        toast.success(`Hoş geldiniz, ${bayiData.bayi_adi}`)
        navigate('/bayi-dashboard')
      } else {
        const { error } = await signIn(normalizedEmail, password)
        if (error) throw error

        navigate(loginDestination(searchParams.get('redirect'), location.state?.from))
      }
    } catch (err: any) {
      console.error('Giriş hatası:', err)
      if (err.message?.includes('Email not confirmed')) {
        setError('E-posta adresiniz henüz onaylanmamış. Lütfen e-postanızdaki doğrulama linkini kontrol edin.')
        toast.error('E-posta onayı gerekli')
      } else {
        setError(err.message || 'Giriş yapılırken bir hata oluştu')
        toast.error(err.message || 'Giriş başarısız')
      }
    } finally {
      setLoading(false)
    }
  }

  return <AuthBox icon={LogIn} title="Giriş yap" lead="Alışverişe kaldığınız yerden devam edin.">
    <div className="segment wide" role="group" aria-label="Hesap türü">
      <button type="button" aria-pressed={girisTipi === 'musteri'} className={girisTipi === 'musteri' ? 'on' : ''} onClick={() => setGirisTipi('musteri')}>Müşteri</button>
      <button type="button" aria-pressed={girisTipi === 'bayi'} className={girisTipi === 'bayi' ? 'on' : ''} onClick={() => setGirisTipi('bayi')}>Bayi</button>
    </div>
    {error && <div role="alert" className="notice bad mb-4"><span>{error}</span></div>}
    <form onSubmit={handleSubmit} className="form">
      {girisTipi === 'bayi' && <label>Bayi kodu<input type="text" value={bayiiKodu} onChange={event => setBayiiKodu(event.target.value.toUpperCase())} required placeholder="BAY123456" minLength={5} autoCapitalize="characters" /></label>}
      <label>E-posta<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <PasswordField label="Şifre" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required />
      <Link to="/sifre-sifirla" className="link forgot">Şifremi unuttum</Link>
      <button type="submit" disabled={loading} aria-busy={loading} className="button w-full">{loading ? 'Giriş yapılıyor…' : girisTipi === 'bayi' ? 'Bayi olarak giriş yap' : 'Giriş yap'}<ArrowRight size={19} aria-hidden="true" /></button>
    </form>
    <p className="dealer"><Award size={18} aria-hidden="true" /><span>{girisTipi === 'musteri' ? <>Hesabınız yok mu? <Link to="/kayit" className="link">Kayıt olun</Link></> : 'Bayi hesabı için yönetici tarafından oluşturulan bilgilerle giriş yapın.'}</span></p>
  </AuthBox>
}
