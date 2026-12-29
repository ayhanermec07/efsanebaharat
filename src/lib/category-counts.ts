import type { CatalogCategory } from './catalog'
import { getCategoryBranchIds } from './category-hierarchy'
import { publicSupabase } from './supabase'

let cached: Promise<Map<string, number>> | null = null

// Kategori penceresi ilk açıldığında bir kez okunur: kategori başına satıştaki ürün sayısı.
export function loadCategoryCounts(): Promise<Map<string, number>> {
  if (!cached) {
    cached = (async () => {
      const counts = new Map<string, number>()
      const size = 1000
      for (let offset = 0; ; offset += size) {
        const { data, error } = await publicSupabase.from('urunler').select('kategori_id').eq('aktif_durum', true)
          .order('id').range(offset, offset + size - 1)
        if (error) throw error
        for (const row of data || []) if (row.kategori_id) counts.set(row.kategori_id, (counts.get(row.kategori_id) || 0) + 1)
        if (!data || data.length < size) return counts
      }
    })()
    cached.catch(() => { cached = null })
  }
  return cached
}

export function branchCount(categories: CatalogCategory[], counts: Map<string, number>, id: string) {
  let total = 0
  for (const branch of getCategoryBranchIds(categories, id)) total += counts.get(branch) || 0
  return total
}
