import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, KeyRound, Plus, RefreshCw, ShieldOff } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { copyToClipboard } from '../../utils/xmlGenerator'

// Muhasebe programları için API anahtarları. Ham anahtar yalnız oluşturulduğunda bir kez gösterilir;
// veritabanında özet saklanır. Oluşturma/iptal muhasebe-api-anahtar Edge fonksiyonuyla yapılır.

type Yetki = 'siparis_oku' | 'siparis_isaretle' | 'stok_fiyat_yaz' | 'cari_oku' | 'urun_yaz'
type Anahtar = {
  id: string
  ad: string
  anahtar_onek: string
  yetkiler: Yetki[]
  aktif: boolean
  olusturma_tarihi: string
  son_kullanim: string | null
  iptal_tarihi: string | null
}

const YETKILER: { id: Yetki; label: string; aciklama: string }[] = [
  { id: 'siparis_oku', label: 'Siparişleri oku', aciklama: 'Kesinleşmiş siparişleri kalemleriyle alır' },
  { id: 'siparis_isaretle', label: 'Aktarıldı işaretle', aciklama: 'Siparişi aktarıldı yapar, fatura no yazar' },
  { id: 'stok_fiyat_yaz', label: 'Stok ve fiyat yaz', aciklama: 'Ürün koduna göre stok/fiyat günceller' },
  { id: 'cari_oku', label: 'Carileri oku', aciklama: 'Müşteri ve bayi listesini alır' },
  { id: 'urun_yaz', label: 'Ürün gönder', aciklama: 'Yeni ürün açar; ad, kategori, görsel, stok ve fiyatı günceller' },
]
const YETKI_ETIKET = Object.fromEntries(YETKILER.map((y) => [y.id, y.label])) as Record<Yetki, string>
const API_ADRESI = `${String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')}/functions/v1/muhasebe-api`

const tarih = (value: string | null) => value ? new Date(value).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—'

async function functionError(error: unknown, fallback: string) {
  const context = (error as { context?: Response })?.context
  try {
    const body = await context?.json()
    if (body?.error?.message) return String(body.error.message)
  } catch { /* gövde yoksa genel mesaj */ }
  return fallback
}

export default function MuhasebeApi() {
  const [anahtarlar, setAnahtarlar] = useState<Anahtar[]>([])
  const [loading, setLoading] = useState(true)
  const [ad, setAd] = useState('')
  const [secili, setSecili] = useState<Yetki[]>(['siparis_oku', 'siparis_isaretle'])
  const [saving, setSaving] = useState(false)
  const [yeniAnahtar, setYeniAnahtar] = useState<{ ad: string; anahtar: string } | null>(null)
  const [kopyalandi, setKopyalandi] = useState(false)

  const yukle = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('muhasebe_api_anahtarlari')
      .select('id,ad,anahtar_onek,yetkiler,aktif,olusturma_tarihi,son_kullanim,iptal_tarihi')
      .order('aktif', { ascending: false })
      .order('olusturma_tarihi', { ascending: false })
    setLoading(false)
    if (error) toast.error('Anahtarlar yüklenemedi')
    else setAnahtarlar((data || []) as Anahtar[])
  }, [])

  useEffect(() => { void yukle() }, [yukle])

  async function olustur(event: React.FormEvent) {
    event.preventDefault()
    const temizAd = ad.trim()
    if (temizAd.length < 2) return toast.error('Program adı en az 2 karakter olmalı')
    if (secili.length === 0) return toast.error('En az bir yetki seçin')
    setSaving(true)
    const { data, error } = await supabase.functions.invoke('muhasebe-api-anahtar', { body: { action: 'create', ad: temizAd, yetkiler: secili } })
    setSaving(false)
    if (error || !data?.anahtar) return toast.error(await functionError(error, 'Anahtar oluşturulamadı'))
    setYeniAnahtar({ ad: temizAd, anahtar: data.anahtar })
    setKopyalandi(false)
    setAd('')
    void yukle()
  }

  async function iptalEt(anahtar: Anahtar) {
    if (!confirm(`"${anahtar.ad}" anahtarı iptal edilsin mi? Bu anahtarı kullanan program hemen erişimini kaybeder; işlem geri alınamaz.`)) return
    const { error } = await supabase.functions.invoke('muhasebe-api-anahtar', { body: { action: 'revoke', id: anahtar.id } })
    if (error) return toast.error(await functionError(error, 'Anahtar iptal edilemedi'))
    toast.success('Anahtar iptal edildi')
    void yukle()
  }

  async function kopyala(text: string) {
    if (await copyToClipboard(text)) {
      setKopyalandi(true)
      toast.success('Kopyalandı')
    }
  }

  const toggle = (id: Yetki) => setSecili((current) => current.includes(id) ? current.filter((y) => y !== id) : [...current, id])

  return (
    <div className="min-w-0 space-y-6">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900"><KeyRound className="h-6 w-6 shrink-0 text-orange-600" />Muhasebe API</h1>
        <p className="mt-1 text-sm text-gray-600">Logo, Mikro, Netsis, Paraşüt gibi muhasebe programlarını siteye bağlamak için her programa ayrı anahtar oluşturun.</p>
      </div>

      {yeniAnahtar && (
        <section className="min-w-0 rounded-lg border border-green-300 bg-green-50 p-4 sm:p-6" aria-live="polite">
          <h2 className="font-semibold text-green-900">"{yeniAnahtar.ad}" için anahtar oluşturuldu</h2>
          <p className="mt-1 text-sm text-green-800">Bu anahtarı şimdi kopyalayıp muhasebe programına girin. <strong>Bir daha gösterilmez</strong>; kaybederseniz iptal edip yenisini oluşturun.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <code className="min-w-0 flex-1 break-all rounded border border-green-300 bg-white px-3 py-2 text-xs sm:text-sm">{yeniAnahtar.anahtar}</code>
            <button type="button" onClick={() => void kopyala(yeniAnahtar.anahtar)} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-green-700 px-4 text-sm font-semibold text-white hover:bg-green-800">
              {kopyalandi ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{kopyalandi ? 'Kopyalandı' : 'Kopyala'}
            </button>
          </div>
          <button type="button" onClick={() => setYeniAnahtar(null)} className="mt-3 min-h-10 text-sm font-medium text-green-900 underline">Kaydettim, gizle</button>
        </section>
      )}

      <section className="min-w-0 rounded-lg bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-gray-900">Yeni anahtar</h2>
        <form onSubmit={(event) => void olustur(event)} className="mt-3 space-y-4">
          <label className="block max-w-md">
            <span className="mb-1 block text-sm font-medium text-gray-700">Program adı</span>
            <input value={ad} onChange={(event) => setAd(event.target.value)} maxLength={80} placeholder="Örn. Logo Tiger" className="min-h-11 w-full rounded-lg border border-gray-300 px-3 text-sm" />
          </label>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-gray-700">Yetkiler</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {YETKILER.map((yetki) => (
                <label key={yetki.id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 hover:bg-gray-50">
                  <input type="checkbox" checked={secili.includes(yetki.id)} onChange={() => toggle(yetki.id)} className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0"><span className="block text-sm font-medium text-gray-900">{yetki.label}</span><span className="block text-xs text-gray-500">{yetki.aciklama}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50">
            <Plus className="h-4 w-4" />{saving ? 'Oluşturuluyor...' : 'Anahtar oluştur'}
          </button>
        </form>
      </section>

      <section className="min-w-0 rounded-lg bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">Anahtarlar</h2>
          <button type="button" onClick={() => void yukle()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-medium"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Yenile</button>
        </div>
        {!loading && anahtarlar.length === 0 && <p className="mt-3 text-sm text-gray-500">Henüz anahtar yok.</p>}
        <ul className="mt-3 divide-y divide-gray-100">
          {anahtarlar.map((anahtar) => (
            <li key={anahtar.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium text-gray-900">
                  <span className="truncate">{anahtar.ad}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${anahtar.aktif ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}`}>{anahtar.aktif ? 'Etkin' : 'İptal'}</span>
                </p>
                <p className="mt-0.5 text-xs text-gray-500"><code>{anahtar.anahtar_onek}_…</code> · Oluşturma {tarih(anahtar.olusturma_tarihi)} · Son kullanım {tarih(anahtar.son_kullanim)}{anahtar.iptal_tarihi ? ` · İptal ${tarih(anahtar.iptal_tarihi)}` : ''}</p>
                <p className="mt-1 flex flex-wrap gap-1">{anahtar.yetkiler.map((y) => <span key={y} className="rounded bg-orange-50 px-2 py-0.5 text-xs text-orange-800">{YETKI_ETIKET[y] || y}</span>)}</p>
              </div>
              {anahtar.aktif && (
                <button type="button" onClick={() => void iptalEt(anahtar)} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-red-200 px-3 text-sm font-medium text-red-700 hover:bg-red-50">
                  <ShieldOff className="h-4 w-4" />İptal et
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="min-w-0 rounded-lg bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-gray-900">Entegratöre verilecek bilgiler</h2>
        <p className="mt-1 text-sm text-gray-600">Anahtar her istekte <code>X-Api-Key</code> başlığında gönderilir.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <code className="min-w-0 flex-1 break-all rounded border border-gray-200 bg-gray-50 px-3 py-2 text-xs sm:text-sm">{API_ADRESI}</code>
          <button type="button" onClick={() => void copyToClipboard(API_ADRESI).then(() => toast.success('Adres kopyalandı'))} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-medium"><Copy className="h-4 w-4" />Adresi kopyala</button>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead><tr className="border-b text-xs uppercase text-gray-500"><th className="py-2 pr-4">İstek</th><th className="py-2">Ne yapar</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              <tr><td className="whitespace-nowrap py-2 pr-4 font-mono text-xs">GET /durum</td><td className="py-2">Bağlantıyı ve anahtar yetkilerini dener</td></tr>
              <tr><td className="whitespace-nowrap py-2 pr-4 font-mono text-xs">GET /siparisler</td><td className="py-2">Aktarılmamış kesinleşmiş siparişler (sayfalı)</td></tr>
              <tr><td className="whitespace-nowrap py-2 pr-4 font-mono text-xs">POST /siparisler/aktarildi</td><td className="py-2">Siparişleri aktarıldı işaretler, fatura no yazar</td></tr>
              <tr><td className="whitespace-nowrap py-2 pr-4 font-mono text-xs">POST /stok-fiyat</td><td className="py-2">Ürün koduna göre stok ve fiyat günceller (en çok 500 kalem)</td></tr>
              <tr><td className="whitespace-nowrap py-2 pr-4 font-mono text-xs">POST /urunler</td><td className="py-2">Ürün koduna göre ürün açar veya günceller (en çok 100 ürün)</td></tr>
              <tr><td className="whitespace-nowrap py-2 pr-4 font-mono text-xs">GET /cariler</td><td className="py-2">Müşteri ve bayi kartları (değişenler)</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-gray-500">Ayrıntılı teknik belge: <code>supabase/docs/muhasebe-api.md</code>. Muhasebeden gelen ürün, stok ve fiyat XML içe aktarmasıyla aynı kuralları izler: 0 stok ürünü satışa kapatır, kilitli KDV/marka değişmez.</p>
        <p className="mt-2 flex items-start gap-2 rounded-lg bg-yellow-50 p-3 text-xs text-yellow-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">Ürünleri bu API ile gönderen programa geçtiyseniz XML Yönetimi'nde eski kaynağın <strong>otomatik güncellemesini kapatın</strong>; yoksa eski XML yeni verilerin üzerine yazar.</span>
        </p>
      </section>
    </div>
  )
}
