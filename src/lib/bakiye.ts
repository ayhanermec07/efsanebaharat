import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { formatPrice } from './currency'
import { supabase } from './supabase'

// Bakiye (ön ödeme) ekranlarının ortak yardımcıları. Buradaki hesaplar yalnız gösterim içindir;
// tutar, hediye ve bakiye her zaman sunucuda (20261231000100_bakiye_sistemi.sql) belirlenir.

export type BakiyeHedefi = 'bayi' | 'xml_musteri'
export type BakiyeHesabi = { ana_bakiye: number; hediye_bakiye: number }
export type BakiyeKampanyasi = { id: string; ad: string; alt_tutar: number; hediye_turu: 'tutar' | 'yuzde'; hediye_degeri: number }
export type YonetimKampanyasi = BakiyeKampanyasi & { hedef: 'hepsi' | 'bayi' | 'xml_musteri'; baslangic: string; bitis: string | null; aktif: boolean }
export type BakiyeTalebi = {
  id: string; talep_no: string; musteri_id: string; tutar: number; durum: 'bekliyor' | 'onaylandi' | 'reddedildi' | 'iptal'
  dekont_adi: string | null; musteri_notu: string | null; kampanya_anlik: BakiyeKampanyasi[]
  onaylanan_tutar: number | null; hediye_tutar: number | null; karar_notu: string | null; karar_tarihi: string | null; olusturma_tarihi: string
}
export type BakiyeHareketi = {
  id: string; sira: number; musteri_id: string; tur: string; ana_tutar: number; hediye_tutar: number; ana_sonra: number; hediye_sonra: number
  aciklama: string | null; geri_alinan_id: string | null; olusturma_tarihi: string
}

// Dosya yolu, işlemi yapan ve işlem anahtarı tarayıcıya kapalıdır; bu yüzden sütunlar tek tek istenir.
export const TALEP_SUTUNLARI = 'id, talep_no, musteri_id, tutar, durum, dekont_adi, musteri_notu, kampanya_anlik, onaylanan_tutar, hediye_tutar, karar_notu, karar_tarihi, olusturma_tarihi'
export const HAREKET_SUTUNLARI = 'id, sira, musteri_id, tur, ana_tutar, hediye_tutar, ana_sonra, hediye_sonra, aciklama, geri_alinan_id, olusturma_tarihi'

export const HAREKET_ADLARI: Record<string, string> = {
  havale: 'Havale ile yükleme', elle_yukleme: 'Bakiye yüklendi', elle_hediye: 'Hediye bakiye', elle_dusme: 'Bakiye düşüldü',
  nakit_iade: 'Para iadesi', siparis: 'Sipariş ödemesi', siparis_iade: 'Sipariş iadesi', geri_alma: 'Düzeltme',
}
export const TALEP_DURUMLARI: Record<BakiyeTalebi['durum'], string> = { bekliyor: 'Onay bekliyor', onaylandi: 'Onaylandı', reddedildi: 'Reddedildi', iptal: 'Vazgeçildi' }
/** Yönetici yalnız bu türleri geri alabilir; sipariş hareketi siparişin iptaliyle döner. */
export const GERI_ALINABILIR = ['havale', 'elle_yukleme', 'elle_hediye', 'elle_dusme', 'nakit_iade']

const HATALAR: Record<string, string> = {
  ADMIN_REQUIRED: 'Bu işlem için yönetici yetkisi gerekiyor.',
  BAKIYE_YETERSIZ: 'Bakiye bu işlem için yeterli değil.',
  BAKIYE_YETKI_YOK: 'Bakiye yalnız aktif bayi ve XML müşterileri içindir.',
  BAKIYE_TUTAR_GECERSIZ: 'Tutar 1 TL ile 1.000.000 TL arasında olmalıdır.',
  BAKIYE_BEKLEYEN_SINIRI: 'En fazla 3 bekleyen talebiniz olabilir. Önce bekleyen taleplerin sonuçlanmasını bekleyin.',
  BAKIYE_TALEP_YOK: 'Talep bulunamadı.',
  BAKIYE_TALEP_SONUCLANDI: 'Bu talep daha önce sonuçlanmış.',
  BAKIYE_ACIKLAMA_GEREKLI: 'En az 3 harflik bir açıklama yazın.',
  BAKIYE_GERI_ALINAMAZ: 'Bu hareket buradan geri alınamaz.',
  BAKIYE_ZATEN_GERI_ALINDI: 'Bu hareket daha önce geri alınmış.',
  BAKIYE_MUSTERI_YOK: 'Müşteri bulunamadı.',
}
export function bakiyeHatasi(error: unknown, fallback: string): string {
  const message = String((error as { message?: string })?.message || '')
  const code = Object.keys(HATALAR).find(key => message.includes(key))
  return code ? HATALAR[code] : fallback
}

/** "1.000", "1.000,50", "1000,5" ve "1000.50" yazımlarını okur; geçersizse null. */
export function tutarOku(text: string): number | null {
  const raw = text.replace(/\s|TL|₺/gi, '')
  const plain = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(raw) ? raw.replace(/\./g, '') : raw
  if (!/^\d+([.,]\d{1,2})?$/.test(plain)) return null
  const value = Number(plain.replace(',', '.'))
  return value > 0 && value <= 1_000_000 ? value : null
}

/** Sunucudaki bakiye_kampanya_sec ile aynı seçim: tutara uyan en yüksek tek hediye. */
export function hediyeHesapla(kampanyalar: BakiyeKampanyasi[] | null | undefined, tutar: number | null): { kampanya: BakiyeKampanyasi; hediye: number } | null {
  if (!tutar) return null
  const uygun = (kampanyalar || []).filter(k => tutar >= Number(k.alt_tutar))
    .map(kampanya => ({ kampanya, hediye: kampanya.hediye_turu === 'yuzde' ? Math.round(Math.round(tutar * 100) * Math.round(Number(kampanya.hediye_degeri) * 100) / 10_000) / 100 : Number(kampanya.hediye_degeri) }))
  return uygun.sort((a, b) => b.hediye - a.hediye || Number(b.kampanya.alt_tutar) - Number(a.kampanya.alt_tutar) || (a.kampanya.id < b.kampanya.id ? -1 : 1))[0] || null
}

export const kisaFiyat = (value: number) => formatPrice(Number(value)).replace(/,00$/, '')
export function kampanyaCumlesi(k: BakiyeKampanyasi): string {
  const alt = Number(k.alt_tutar); const deger = Number(k.hediye_degeri)
  return k.hediye_turu === 'yuzde'
    ? `${kisaFiyat(alt)} ve üzeri yüklemeye %${String(deger).replace('.', ',')} hediye`
    : `${kisaFiyat(alt)} ve üzeri yüklemeye ${kisaFiyat(deger)} hediye`
}
/** Yönetim listesindeki durum ve rozet rengi. */
export function kampanyaDurumu(k: YonetimKampanyasi): [string, string] {
  if (!k.aktif) return ['Kapalı', 'bg-gray-100 text-gray-800']
  if (new Date(k.baslangic) > new Date()) return ['Başlamadı', 'bg-yellow-100 text-yellow-800']
  if (k.bitis && new Date(k.bitis) <= new Date()) return ['Süresi doldu', 'bg-gray-100 text-gray-800']
  return ['Yayında', 'bg-green-100 text-green-800']
}

export const bakiyeToplami = (hesap: BakiyeHesabi | null | undefined) => Math.round((Number(hesap?.ana_bakiye || 0) + Number(hesap?.hediye_bakiye || 0)) * 100) / 100
export const hareketTutari = (h: Pick<BakiyeHareketi, 'ana_tutar' | 'hediye_tutar'>) => Math.round((Number(h.ana_tutar) + Number(h.hediye_tutar)) * 100) / 100
export const isaretliFiyat = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatPrice(Math.abs(value))}`
export const tarihSaat = (value: string) => new Date(value).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Oturumdaki müşterinin bakiyesi. hedef null ise bakiye hakkı yoktur (veya sunucuda sistem henüz kurulu değildir). */
export function useBakiye() {
  const { user, musteriData } = useAuth()
  const musteriId = musteriData?.id
  const tip = musteriData?.musteri_tipi
  const [state, setState] = useState<{ hedef: BakiyeHedefi | null; hesap: BakiyeHesabi; loading: boolean; error: boolean }>({ hedef: null, hesap: { ana_bakiye: 0, hediye_bakiye: 0 }, loading: true, error: false })
  const yenile = useCallback(async () => {
    if (!user || !musteriId || (tip !== 'bayi' && tip !== 'xml_musteri')) { setState(current => ({ ...current, hedef: null, loading: false, error: false })); return }
    const [hedef, hesap] = await Promise.all([
      supabase.rpc('bakiye_hedefim'),
      supabase.from('bakiye_hesaplari').select('ana_bakiye, hediye_bakiye').eq('musteri_id', musteriId).maybeSingle(),
    ])
    setState({ hedef: hedef.error || hesap.error ? null : (hedef.data as BakiyeHedefi | null), hesap: hesap.data || { ana_bakiye: 0, hediye_bakiye: 0 }, loading: false, error: Boolean(hedef.error || hesap.error) })
  }, [user, musteriId, tip])
  useEffect(() => { void yenile() }, [yenile])
  return { ...state, toplam: bakiyeToplami(state.hesap), yenile }
}
