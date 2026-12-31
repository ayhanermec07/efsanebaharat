import type { Recipe } from './recipe'
import { slugify } from './seo-paths.mjs'

export type RecipeForm = Omit<Recipe, 'id' | 'created_at'> & { id: string | null }

export const emptyRecipe = (): RecipeForm => ({
  id: null, slug: '', ad: '', kategori: 'Ana yemek', ozet: '', sure_dakika: 30, porsiyon: 4, malzemeler: [{ olcu: '', ad: '', urunler: [] }], adimlar: [], puf_noktasi: '',
  sorular: [], gorsel_url: null, gorsel_atif: '', gorsel_atif_url: null, seo_baslik: '', seo_aciklama: '', durum: 'taslak', sira: 1000,
})

/** Boş satırları atar, metinleri kırpar; adres boşsa addan üretilir. */
export function recipePayload(form: RecipeForm) {
  const { id: _id, ...rest } = form
  return {
    ...rest, ad: form.ad.trim(), slug: slugify(form.slug || form.ad), ozet: form.ozet.trim(), puf_noktasi: form.puf_noktasi.trim(),
    malzemeler: form.malzemeler.map(item => ({ olcu: item.olcu.trim(), ad: item.ad.trim(), urunler: item.urunler })).filter(item => item.olcu || item.ad || item.urunler.length),
    adimlar: form.adimlar.map(step => step.trim()).filter(Boolean),
    sorular: form.sorular.map(item => ({ soru: item.soru.trim(), cevap: item.cevap.trim() })).filter(item => item.soru || item.cevap),
    gorsel_url: form.gorsel_url || null, gorsel_atif: form.gorsel_atif.trim(), gorsel_atif_url: form.gorsel_atif_url?.trim() || null,
    seo_baslik: form.seo_baslik.trim(), seo_aciklama: form.seo_aciklama.trim(),
  }
}

/** Kaydetmeden önce kullanıcıya gösterilecek eksikler. Aynı kurallar veritabanında da vardır. */
export function recipeProblems(payload: ReturnType<typeof recipePayload>): string[] {
  const out: string[] = []
  if (payload.ad.length < 2) out.push('Tarif adını yazın.')
  if (!payload.slug) out.push('Sayfa adresi en az bir harf ya da rakam içermeli.')
  if (!(payload.sure_dakika >= 1 && payload.sure_dakika <= 2880)) out.push('Süre 1-2880 dakika arasında olmalı.')
  if (!(payload.porsiyon >= 1 && payload.porsiyon <= 200)) out.push('Kişi sayısı 1-200 arasında olmalı.')
  if (payload.gorsel_atif_url && !/^https?:\/\/\S+$/.test(payload.gorsel_atif_url)) out.push('Fotoğraf kaynağı bağlantısı https:// ile başlamalı.')
  if (payload.sorular.some(item => !item.soru || !item.cevap)) out.push('Her sorunun cevabını da yazın.')
  if (payload.durum !== 'yayinda') return out
  if (!payload.ozet) out.push('Yayınlamak için kısa özet yazın.')
  if (!payload.gorsel_url) out.push('Yayınlamak için fotoğraf ekleyin.')
  if (!payload.adimlar.length) out.push('Yayınlamak için en az bir hazırlama adımı yazın.')
  if (!payload.malzemeler.length) out.push('Yayınlamak için en az bir malzeme ekleyin.')
  const missing = payload.malzemeler.filter(item => !item.olcu || !item.ad).map(item => item.ad || item.olcu || 'adsız satır')
  if (missing.length) out.push(`Ölçüsü ya da adı eksik malzeme: ${missing.join(', ')}.`)
  return out
}
