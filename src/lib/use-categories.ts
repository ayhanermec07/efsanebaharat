import { useEffect, useState } from 'react'
import type { CatalogCategory } from './catalog'
import { loadCategories } from './category-hierarchy'
import { publicSupabase } from './supabase'

let cached: Promise<CatalogCategory[]> | null = null

// Üst menü, şerit ve kategori sayfası aynı listeyi tek istekle paylaşır; hata önbelleğe alınmaz.
export function sharedCategories(): Promise<CatalogCategory[]> {
  if (!cached) {
    cached = loadCategories(publicSupabase, true)
    cached.catch(() => { cached = null })
  }
  return cached
}

export function useCategories() {
  const [categories, setCategories] = useState<CatalogCategory[]>([])
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setFailed(false)
    sharedCategories().then(
      data => { if (active) setCategories(data) },
      () => { if (active) setFailed(true) },
    )
    return () => { active = false }
  }, [attempt])
  return { categories, failed, retry: () => setAttempt(value => value + 1) }
}
