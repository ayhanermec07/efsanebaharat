import { useEffect, useState } from 'react'
import { publicSupabase } from './supabase'

// Kampanyalar bağlantısı yalnız sayfada gösterilecek aktif kampanya varken
// menüde görünür. Sonuç sekme boyunca bir kez sorgulanır.
let cached: Promise<boolean> | null = null

function loadHasActiveCampaigns(): Promise<boolean> {
  if (!cached) {
    const now = new Date().toISOString()
    cached = Promise.resolve(
      publicSupabase
        .from('kampanyalar')
        .select('id', { count: 'exact', head: true })
        .eq('aktif', true)
        .lte('baslangic_tarihi', now)
        .gte('bitis_tarihi', now)
        .neq('kapsam', 'tum_urunler'),
    ).then(({ count, error }) => !error && Number(count) > 0, () => false)
  }
  return cached
}

export function useHasActiveCampaigns(): boolean {
  const [hasCampaigns, setHasCampaigns] = useState(false)
  useEffect(() => {
    let active = true
    void loadHasActiveCampaigns().then((value) => { if (active) setHasCampaigns(value) })
    return () => { active = false }
  }, [])
  return hasCampaigns
}
