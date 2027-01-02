import { supabase } from './supabase'

export type BayiSatisi = { siparis_id: string; siparis_no: string; bayi_id: string; bayii_kodu: string; bayi_adi: string; satis_tarihi: string; toplam_tutar: number; urun_cesidi: number }
export type BayiSatisOzeti = { toplam_tutar: number; siparis_sayisi: number; bu_ay: number; satislar: BayiSatisi[] }

/** Ödenmiş bayi siparişlerinin özeti. Yönetici bütün bayileri, bayi yalnız kendi siparişlerini görür; ayrım sunucudadır. */
export async function loadBayiSatislari(filtre: { bayiId?: string; baslangic?: string; bitis?: string; limit?: number } = {}): Promise<BayiSatisOzeti> {
  const { data, error } = await supabase.rpc('bayi_satis_ozeti', {
    p_bayi_id: filtre.bayiId || null, p_baslangic: filtre.baslangic || null, p_bitis: filtre.bitis || null, p_limit: filtre.limit ?? 5000,
  })
  if (error) throw error
  return data as BayiSatisOzeti
}
