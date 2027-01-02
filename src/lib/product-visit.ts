import { publicSupabase } from './supabase'

const sayilan = new Set<string>()

/** Yönetim panelindeki ziyaret grafiği için ürünün günlük sayısını bir artırır. Kişi, IP ve cihaz bilgisi gönderilmez; aynı açılışta ürün bir kez sayılır. */
export function ziyaretiSay(urunId: string) {
  if (sayilan.has(urunId)) return
  sayilan.add(urunId)
  // Sayım isteğe bağlıdır; hata müşterinin sayfasını etkilemez.
  void publicSupabase.rpc('urun_ziyareti_say', { p_urun_id: urunId }).then(() => undefined, () => undefined)
}
