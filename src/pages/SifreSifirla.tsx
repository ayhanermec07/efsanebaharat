import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, KeyRound, Mail } from 'lucide-react'
import AuthBox, { PasswordField } from '../components/AuthBox'
import { supabase } from '../lib/supabase'
import { CUSTOMER_PASSWORD_HINT, isValidCustomerPassword } from '../lib/password-policy'

export default function SifreSifirla({ mode = 'request' }: { mode?: 'request' | 'update' }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [checkingSession, setCheckingSession] = useState(mode === 'update')
  const [hasSession, setHasSession] = useState(false)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (mode !== 'update') return
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setHasSession(Boolean(session))
        setCheckingSession(false)
      }
    })
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (active) {
        setHasSession(!sessionError && Boolean(data.session))
        setCheckingSession(false)
      }
    }).catch(() => {
      if (active) setCheckingSession(false)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [mode])

  async function requestReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/sifre-yenile`,
      })
      if (resetError) throw resetError
      // Hesabın varlığını açıklamayan aynı sonucu göster.
      setSuccess(true)
    } catch {
      setError('İstek gönderilemedi. Biraz sonra tekrar deneyin.')
    } finally {
      setLoading(false)
    }
  }

  async function updatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    if (!isValidCustomerPassword(password)) {
      setError(CUSTOMER_PASSWORD_HINT)
      return
    }
    if (password !== confirmation) {
      setError('Şifreler eşleşmiyor.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      setPassword('')
      setConfirmation('')
      setSuccess(true)
    } catch {
      setError('Şifre değiştirilemedi. Bağlantı süresi dolmuş olabilir; yeni bir bağlantı isteyin.')
    } finally {
      setLoading(false)
    }
  }

  const updating = mode === 'update'
  return <AuthBox icon={updating ? KeyRound : Mail} title={updating ? 'Yeni şifre belirle' : 'Şifreni sıfırla'} lead={success ? undefined : updating ? 'Hesabınız için yeni bir şifre girin.' : 'E-posta adresinizi yazın; hesabınız varsa sıfırlama bağlantısı gönderelim.'}>
    {error && <p role="alert" className="notice bad mb-4"><span>{error}</span></p>}
    {success ? <div role="status"><p className="notice mb-4"><Check size={18} aria-hidden="true" /><span>{updating ? 'Şifreniz güncellendi. Yeni şifrenizle giriş yapabilirsiniz.' : 'Bu e-postaya kayıtlı bir hesap varsa sıfırlama bağlantısı gönderildi. Gelen kutunuzu ve spam klasörünü kontrol edin.'}</span></p>
      <Link to="/giris" className="button w-full">Giriş sayfasına dön</Link></div>
      : updating && checkingSession ? <p role="status">Bağlantı doğrulanıyor…</p>
      : updating && !hasSession ? <><p role="alert" className="notice bad mb-4"><span>Bağlantı geçersiz veya süresi dolmuş. Yeni bir sıfırlama bağlantısı isteyin.</span></p><Link to="/sifre-sifirla" className="button w-full">Yeni bağlantı iste</Link></>
      : updating ? <form onSubmit={updatePassword} className="form">
        <PasswordField label="Yeni şifre" autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} />
        <PasswordField label="Yeni şifreyi tekrar girin" autoComplete="new-password" minLength={8} required value={confirmation} onChange={event => setConfirmation(event.target.value)} />
        <p className="hint">{CUSTOMER_PASSWORD_HINT}</p>
        <button type="submit" disabled={loading} aria-busy={loading} className="button w-full">{loading ? 'Güncelleniyor…' : 'Şifreyi güncelle'}</button>
      </form>
      : <form onSubmit={requestReset} className="form">
        <label>E-posta adresi<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
        <button type="submit" disabled={loading} aria-busy={loading} className="button w-full">{loading ? 'Gönderiliyor…' : 'Sıfırlama bağlantısı gönder'}</button>
      </form>}
    {!success && <Link to="/giris" className="more mt-3 justify-center">Giriş sayfasına dön</Link>}
  </AuthBox>
}
