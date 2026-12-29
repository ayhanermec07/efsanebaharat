import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'

const MIN = 10
const MAX = 1000

export default function UrunSoruModul({ urunId, urunAdi }: { urunId: string; urunAdi: string }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const question = text.trim()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!user) {
      toast.error('Soru sormak için giriş yapmalısınız')
      navigate('/giris', { state: { from: `/urun/${urunId}` } })
      return
    }
    if (question.length < MIN || question.length > MAX) {
      toast.error(`Soru ${MIN} ile ${MAX} karakter arasında olmalıdır`)
      return
    }
    setSending(true)
    try {
      const { error } = await supabase.from('sorular').insert([{
        kullanici_id: user.id, urun_id: urunId, konu: `Ürün Hakkında: ${urunAdi}`, soru_metni: question, durum: 'beklemede',
      }])
      if (error) throw error
      setText('')
      setSent(true)
    } catch (error) {
      console.error('Soru gönderme hatası:', error)
      toast.error('Sorunuz gönderilemedi. Lütfen tekrar deneyin.')
    } finally {
      setSending(false)
    }
  }

  return <section className="sand" aria-labelledby="urun-soru"><div className="wrap blockSpace questions">
    <div><h2 id="urun-soru">Ürün hakkında soru sorun</h2><p>Sorunuzu yanıtladığımızda Hesabım → Sorularım bölümünde görebilirsiniz.{!user && ' Göndermek için giriş yapmanız gerekir.'}</p></div>
    {sent ? <p className="notice" role="status"><Check size={18} aria-hidden="true" /><span>Sorunuz alındı. En kısa sürede yanıtlayacağız.</span><button type="button" className="link min-h-11" onClick={() => setSent(false)}>Yeni soru sor</button></p>
      : <form className="form" onSubmit={submit}>
        <label>Sorunuz<textarea required rows={3} minLength={MIN} maxLength={MAX} value={text} onChange={event => setText(event.target.value)} placeholder="Ürünle ilgili merak ettiğinizi yazın" /></label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button className="button" disabled={sending}>{sending ? 'Gönderiliyor…' : 'Soruyu gönder'}<ArrowRight size={19} aria-hidden="true" /></button>
          <span className="hint !mt-0">{text.length} / {MAX}</span>
        </div>
      </form>}
  </div></section>
}
