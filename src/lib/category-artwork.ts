import type { CatalogCategory } from './catalog'

export const CATEGORY_THEMES = [
  ['spice', 'Baharat'], ['oil', 'Yağ'], ['soap', 'Sabun'], ['delight', 'Lokum'],
  ['water', 'Bitki suyu'], ['paste', 'Macun'], ['essence', 'Esans'], ['color', 'Gıda boyası'],
  ['cream', 'Krem'], ['molasses', 'Pekmez'], ['vinegar', 'Sirke'], ['shampoo', 'Şampuan'], ['salt', 'Tuz'],
] as const
export type ThemeKey = (typeof CATEGORY_THEMES)[number][0] | 'plain'
export type ThemeField = 'urun_detay_temasi' | 'banner_temasi'

// Yönetici hiçbir üst kategoride detay teması seçmediyse kategori adına göre varsayılan motif.
// Yönetimden seçilen tema (plain dahil) her zaman önce gelir.
const DEFAULT_DETAIL_THEMES: Record<string, ThemeKey> = {
  'baharatlar': 'spice', 'bitki çayları': 'spice', 'şifalı bitkiler': 'spice', 'tohumlar ve çekirdekler': 'spice',
  'bitkisel yağlar': 'oil', 'uçucu yağlar ve esanslar': 'essence', 'sabunlar': 'soap',
  'krem, jel ve balsamlar': 'cream', 'şampuan ve saç bakımı': 'shampoo', 'tuz çeşitleri': 'salt',
  'şekerleme ve lokum': 'delight', 'pekmez, macun ve şuruplar': 'molasses', 'pekmez ve ekşiler': 'molasses',
  'bitkisel macunlar': 'paste', 'sirke ve bitki suları': 'vinegar', 'sirkeler': 'vinegar', 'bitki suları': 'water',
}

export function resolveCategoryTheme(categories: CatalogCategory[], id: string | null | undefined, field: ThemeField): ThemeKey {
  const byId = new Map(categories.map(category => [category.id, category]))
  const visited = new Set<string>()
  let category = byId.get(id || '')
  let fallback: ThemeKey | undefined
  while (category && !visited.has(category.id)) {
    visited.add(category.id)
    const value = category[field]
    if (value != null) return CATEGORY_THEMES.some(([key]) => key === value) ? value as ThemeKey : 'plain'
    if (field === 'urun_detay_temasi') fallback ??= DEFAULT_DETAIL_THEMES[(category.kategori_adi || '').trim().toLocaleLowerCase('tr')]
    category = byId.get(category.ust_kategori_id || '')
  }
  return fallback || 'plain'
}

export function hasCategoryTheme(categories: CatalogCategory[], id: string, field: ThemeField): boolean {
  const byId = new Map(categories.map(category => [category.id, category]))
  const visited = new Set<string>()
  let category = byId.get(id)
  while (category && !visited.has(category.id)) {
    visited.add(category.id)
    if (category[field] != null) return true
    category = byId.get(category.ust_kategori_id || '')
  }
  return false
}

const EXTRA_BANNER_THEMES: Record<string, ThemeKey> = {
  'gıda takviyeleri': 'paste', 'gıda ve mutfak': 'color', 'kahve ve toz içecekler': 'paste',
  'kişisel bakım ve kozmetik': 'cream', 'kurutulmuş meyveler': 'molasses', 'tütsü ve aromaterapi': 'essence',
  'arı ürünleri': 'molasses', 'demet bitkiler': 'spice',
}

// Sayfa başlığındaki motif: yönetimden seçilen banner teması, yoksa kategori adına göre varsayılan.
export function bannerTheme(categories: CatalogCategory[], id: string | null | undefined): ThemeKey {
  if (!id) return 'plain'
  if (hasCategoryTheme(categories, id, 'banner_temasi')) return resolveCategoryTheme(categories, id, 'banner_temasi')
  const byId = new Map(categories.map(category => [category.id, category]))
  const visited = new Set<string>()
  let category = byId.get(id)
  while (category && !visited.has(category.id)) {
    visited.add(category.id)
    const name = (category.kategori_adi || '').trim().toLocaleLowerCase('tr')
    const theme = DEFAULT_DETAIL_THEMES[name] || EXTRA_BANNER_THEMES[name]
    if (theme) return theme
    category = byId.get(category.ust_kategori_id || '')
  }
  return 'plain'
}
