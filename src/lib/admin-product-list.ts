import { supabase } from './supabase'

export type AdminProduct = { id: string; urun_adi: string; aktif_durum: boolean; marka: string; gorsel: string | null }

// Bütün ürünler bir kez okunur; Türkçe büyük/küçük harf araması tarayıcıda yapılır.
export async function loadAdminProducts(): Promise<AdminProduct[]> {
  const rows: any[] = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await supabase.from('urunler').select('id, urun_adi, aktif_durum, ana_gorsel_url, markalar(marka_adi)').order('urun_adi').order('id').range(from, from + 499)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < 500) break
  }
  return rows.map(row => ({ id: row.id, urun_adi: row.urun_adi, aktif_durum: row.aktif_durum, marka: row.markalar?.marka_adi || '', gorsel: row.ana_gorsel_url || null }))
}
