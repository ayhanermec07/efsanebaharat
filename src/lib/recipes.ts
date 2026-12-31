import type { Recipe, RecipeCard } from './recipe'
import { supabase } from './supabase'

const CARD = 'id, slug, ad, kategori, ozet, sure_dakika, porsiyon, gorsel_url'

/** Yayındaki tarifler, yönetimdeki sırayla. */
export async function loadRecipes(limit = 500): Promise<RecipeCard[]> {
  const { data, error } = await supabase.from('tarifler').select(CARD).eq('durum', 'yayinda').order('sira').order('ad').limit(limit)
  if (error) throw error
  return (data || []) as RecipeCard[]
}

export async function loadRecipe(slug: string): Promise<Recipe | null> {
  const { data, error } = await supabase.from('tarifler').select('*').eq('durum', 'yayinda').eq('slug', slug).maybeSingle()
  if (error) throw error
  return data as Recipe | null
}

/** Verilen ürünün etiketlendiği yayındaki tarifler. */
export async function loadProductRecipes(productId: string): Promise<RecipeCard[]> {
  const { data, error } = await supabase.from('tarifler').select(CARD).eq('durum', 'yayinda')
    .contains('malzemeler', JSON.stringify([{ urunler: [productId] }])).order('sira').order('ad').limit(6)
  if (error) throw error
  return (data || []) as RecipeCard[]
}
