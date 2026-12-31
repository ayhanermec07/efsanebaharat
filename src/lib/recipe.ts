// Tarif türleri ve Google tarif bilgisi. Uygulama ve ön-üretim betiği (scripts/prerender.mjs)
// aynı dosyayı kullanır; bu yüzden burada başka modül içe aktarılmaz.
export const RECIPE_CATEGORIES = ['Çorba', 'Ana yemek', 'Pilav, meze ve salata', 'Hamur işi', 'Tatlı', 'İçecek'] as const

/** `urunler`: etiketli ürün kimlikleri; ilki sitede seçili gelir. */
export interface RecipeIngredient { olcu: string; ad: string; urunler: string[] }
export interface RecipeQuestion { soru: string; cevap: string }
export interface RecipeCard { id: string; slug: string; ad: string; kategori: string; ozet: string; sure_dakika: number; porsiyon: number; gorsel_url: string | null }
export interface Recipe extends RecipeCard {
  malzemeler: RecipeIngredient[]
  adimlar: string[]
  puf_noktasi: string
  sorular: RecipeQuestion[]
  gorsel_atif: string
  gorsel_atif_url: string | null
  seo_baslik: string
  seo_aciklama: string
  durum: 'taslak' | 'yayinda'
  sira: number
  created_at: string
}

export const recipeTitle = (recipe: Pick<Recipe, 'ad' | 'seo_baslik'>) => `${recipe.seo_baslik.trim() || `${recipe.ad} Tarifi`} | Efsane Baharat`
export const recipeDescription = (recipe: Pick<Recipe, 'ozet' | 'seo_aciklama'>) => recipe.seo_aciklama.trim() || recipe.ozet.trim()
// 210 -> "3 sa 30 dk"
export const durationText = (minutes: number) => minutes < 60 ? `${minutes} dk` : `${Math.floor(minutes / 60)} sa${minutes % 60 ? ` ${minutes % 60} dk` : ''}`
export const ingredientText = (item: RecipeIngredient) => `${item.olcu} ${item.ad}`.trim()

export function recipeJsonLd(recipe: Recipe, origin: string) {
  const url = `${origin}/tarif/${recipe.slug}`
  return [{
    '@context': 'https://schema.org', '@type': 'Recipe', name: recipe.ad, description: recipeDescription(recipe), url, inLanguage: 'tr-TR',
    ...(recipe.gorsel_url ? { image: [new URL(recipe.gorsel_url, origin).href] } : {}),
    author: { '@type': 'Organization', name: 'Efsane Baharat', url: `${origin}/` },
    datePublished: recipe.created_at.slice(0, 10), totalTime: `PT${recipe.sure_dakika}M`, recipeYield: `${recipe.porsiyon} kişilik`,
    recipeCategory: recipe.kategori, recipeIngredient: recipe.malzemeler.map(ingredientText),
    recipeInstructions: recipe.adimlar.map((text, index) => ({ '@type': 'HowToStep', name: `${index + 1}. adım`, text, url: `${url}#adim-${index + 1}` })),
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Ana sayfa', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Tarif defteri', item: `${origin}/tarifler` },
      { '@type': 'ListItem', position: 3, name: recipe.ad, item: url },
    ],
  }]
}

export function recipeListJsonLd(recipes: RecipeCard[], origin: string) {
  return { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Tarif defteri', numberOfItems: recipes.length,
    itemListElement: recipes.map((recipe, index) => ({ '@type': 'ListItem', position: index + 1, name: recipe.ad, url: `${origin}/tarif/${recipe.slug}` })) }
}
