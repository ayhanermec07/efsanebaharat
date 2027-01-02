import type { SupabaseClient } from '@supabase/supabase-js'
import { getCategoryBranchIds, loadCategories } from './category-hierarchy'

export interface Kampanya {
  id: string
  kod: string
  ad: string
  aciklama: string
  indirim_tipi: 'yuzde' | 'tutar'
  indirim_degeri: number
  min_sepet_tutari: number
  max_indirim_tutari: number | null
  hedef_grup: 'musteri' | 'bayi' | 'hepsi'
  baslangic_tarihi: string
  bitis_tarihi: string
  kullanim_limiti: number | null
  kullanim_sayisi: number
  aktif: boolean
  /** Listede görünmez; yalnız panelde üretilen tek kullanımlık kodla açılır. */
  tek_kullanimlik?: boolean
  kapsam?: string | null
  kategori_id?: string | null
  marka_id?: string | null
  /** Kategori kampanyasında alt kategorilerle birlikte kapsanan kategoriler. */
  kategoriIds?: string[]
  /** Seçili ürün kampanyasında kapsanan ürünler. */
  urunIds?: string[]
}

export interface KampanyaSatiri { urun_id: string; kategori_id?: string | null; marka_id?: string | null; birim_fiyat: number; miktar: number }

/** Kampanyaların kapsadığı kategori ve ürünleri okur; sepet önizlemesi bununla hesaplanır. */
export async function kapsamlariYukle(client: SupabaseClient, kampanyalar: Kampanya[]): Promise<Kampanya[]> {
  const secili = kampanyalar.filter(k => k.kapsam === 'secili_urunler').map(k => k.id)
  const [kategoriler, urunler] = await Promise.all([
    kampanyalar.some(k => k.kapsam === 'kategori') ? loadCategories(client, false) : [],
    secili.length ? client.from('kampanya_urunler').select('kampanya_id, urun_id').in('kampanya_id', secili) : null,
  ])
  if (urunler?.error) throw urunler.error
  return kampanyalar.map(k => ({
    ...k,
    kategoriIds: k.kapsam === 'kategori' && k.kategori_id ? [...getCategoryBranchIds(kategoriler, k.kategori_id)] : [],
    urunIds: (urunler?.data || []).filter(row => row.kampanya_id === k.id).map(row => row.urun_id as string),
  }))
}

function kapsamda(k: Kampanya, satir: KampanyaSatiri): boolean {
  switch (k.kapsam ?? 'tum_urunler') {
    case 'tum_urunler': return true
    case 'kategori': return Boolean(satir.kategori_id && k.kategoriIds?.includes(satir.kategori_id))
    case 'marka': return Boolean(k.marka_id && satir.marka_id === k.marka_id)
    case 'secili_urunler': return Boolean(k.urunIds?.includes(satir.urun_id))
    default: return false
  }
}

const kurus = (value: number) => Math.round(value * 100) / 100
const tutar = (satirlar: KampanyaSatiri[]) => kurus(satirlar.reduce((sum, satir) => sum + kurus(satir.birim_fiyat * satir.miktar), 0))

/**
 * Sepet önizlemesi; sunucudaki paytr-payment ile aynı kural. Alt sınır bütün
 * sepete bakar, indirim yalnız kapsamdaki ürünlere uygulanır. Kesin tutarı sunucu hesaplar.
 */
export function kampanyaSonucu(k: Kampanya, satirlar: KampanyaSatiri[]): { indirim: number; eksik: number; urunVar: boolean } {
  const kapsamTutari = tutar(satirlar.filter(satir => kapsamda(k, satir)))
  const eksik = Math.max(0, kurus(Number(k.min_sepet_tutari || 0) - tutar(satirlar)))
  let indirim = Number(k.indirim_degeri || 0)
  if (k.indirim_tipi === 'yuzde') {
    indirim = kapsamTutari * indirim / 100
    if (k.max_indirim_tutari) indirim = Math.min(indirim, Number(k.max_indirim_tutari))
  }
  return { indirim: eksik > 0 ? 0 : Math.min(kurus(indirim), kapsamTutari), eksik, urunVar: kapsamTutari > 0 }
}

// Türkiye yıl boyu UTC+3'tür. Kampanya seçilen son günün sonuna kadar sürer.
export const kampanyaBaslangici = (gun: string) => `${gun}T00:00:00+03:00`
export const kampanyaBitisi = (gun: string) => `${gun}T23:59:59+03:00`
export const kampanyaGunu = (zaman?: string | null) =>
  zaman ? new Date(zaman).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) : ''
