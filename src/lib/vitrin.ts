import { productPath } from './seo-paths.mjs'

/** Ana sayfanın üstündeki banner. `site_settings.vitrin` içinde dizi olarak saklanır, Yönetim → Ana Sayfa Banner'dan düzenlenir. */
export interface VitrinSlide {
  id: string
  baslik: string
  vurgu: string
  metin: string
  dugme: string
  /** Site içi adres; boşsa düğme ürünün kendisine gider. */
  baglanti: string
  urunId: string | null
  urunAdi: string
  gorsel: string
  yerlesim: 'doldur' | 'sigdir'
  /** Kırpılan fotoğrafta görünen bölüm: 0 sol/üst, 100 sağ/alt. */
  konum: number
  /** Tamamı gösterilen fotoğrafın büyüklüğü, yüzde. */
  buyukluk: number
  motif: 'baharat' | 'cicek' | 'yok'
  aktif: boolean
}

export const VITRIN_LIMIT = 10
export const VITRIN_MAX = { baslik: 24, vurgu: 24, metin: 160, dugme: 28, urunAdi: 60, baglanti: 300 } as const

const ready = { urunId: null, yerlesim: 'doldur', konum: 83, buyukluk: 100, motif: 'baharat', aktif: true } as const
export const DEFAULT_VITRIN: VitrinSlide[] = [
  { ...ready, id: 'biber', baslik: 'Bir tutam', vurgu: 'Efsane.', metin: 'Pul biberin ateşinden kekiğin ferahlığına, sofranıza yakışan baharatları keşfedin.', dugme: 'Baharatları keşfet', baglanti: '/kategori/baharatlar', urunAdi: 'Pul Biber', gorsel: '/artwork/vitrin/biber1392.webp' },
  { ...ready, id: 'zerdecal', baslik: 'Sofranın', vurgu: 'altın rengi.', metin: 'Bir kaşık zerdeçalla pilavınıza sıcak bir renk, çorbanıza topraksı bir tat katın.', dugme: 'Zerdeçallı pilav tarifi', baglanti: '/tarif/zerdecalli-bademli-pilav', urunAdi: 'Zerdeçal', gorsel: '/artwork/vitrin/zerdecal1392.webp' },
  { ...ready, id: 'gul', baslik: 'Fincanda', vurgu: 'gül kokusu.', metin: 'Sıcak suda usulca açılan goncalarla çay saatine çiçek kokuları eşlik etsin.', dugme: 'Bitki çaylarını keşfet', baglanti: '/kategori/bitki-caylari', urunAdi: 'Gonca Gül', gorsel: '/artwork/vitrin/gul1392.webp', motif: 'cicek' },
]

export const emptySlide = (id: string): VitrinSlide => ({
  ...ready, id, baslik: '', vurgu: '', metin: '', dugme: 'Ürünü incele', baglanti: '', urunAdi: '', gorsel: '', yerlesim: 'sigdir', konum: 50,
})

/** Yalnız site içi adres kabul edilir; kopyalanan tam site adresi kısaltılır. Uygun değilse null döner. */
export function siteLink(value: string): string | null {
  const text = value.trim().replace(/^https?:\/\/(www\.)?efsanebaharat\.com(?=[/?#]|$)/i, '')
  if (!text) return value.trim() ? '/' : ''
  return /^\/(?![/\\])\S*$/.test(text) ? text : null
}

/** Uzun adı kelimeyi bölmeden kısaltır. */
export function shortTitle(name: string, max: number = VITRIN_MAX.vurgu) {
  if (name.length <= max) return name
  const cut = name.slice(0, max + 1), space = cut.lastIndexOf(' ')
  return space > 0 ? cut.slice(0, space) : name.slice(0, max)
}

const isImage = (value: string) => /^(https?:\/\/|\/(?![/\\]))\S+$/.test(value)

/** Kayıttan gelen değeri güvenli biçime çevirir; adsız ya da görselsiz satırlar atılır. */
export function readVitrin(value: unknown): VitrinSlide[] {
  if (!Array.isArray(value)) return []
  const text = (input: unknown, max: number) => typeof input === 'string' ? input.trim().slice(0, max) : ''
  return value.flatMap((row, index): VitrinSlide[] => {
    if (!row || typeof row !== 'object') return []
    const between = (input: unknown, min: number, max: number, fallback: number) => typeof input === 'number' && Number.isFinite(input) ? Math.min(max, Math.max(min, input)) : fallback
    const slide: VitrinSlide = {
      id: text(row.id, 60) || `banner-${index}`, baslik: text(row.baslik, VITRIN_MAX.baslik), vurgu: text(row.vurgu, VITRIN_MAX.vurgu), metin: text(row.metin, VITRIN_MAX.metin),
      dugme: text(row.dugme, VITRIN_MAX.dugme) || 'Ürünü incele', baglanti: siteLink(text(row.baglanti, VITRIN_MAX.baglanti)) ?? '',
      urunId: text(row.urunId, 36) || null, urunAdi: text(row.urunAdi, VITRIN_MAX.urunAdi), gorsel: text(row.gorsel, 600),
      yerlesim: row.yerlesim === 'sigdir' ? 'sigdir' : 'doldur', konum: between(row.konum, 0, 100, 50), buyukluk: between(row.buyukluk, 60, 180, 100),
      motif: row.motif === 'cicek' || row.motif === 'yok' ? row.motif : 'baharat', aktif: row.aktif !== false,
    }
    return slide.urunAdi && (slide.baslik || slide.vurgu) && isImage(slide.gorsel) ? [slide] : []
  }).slice(0, VITRIN_LIMIT)
}

/** Kaydetmeden önce yöneticiye gösterilecek eksikler. */
export function vitrinProblems(slide: VitrinSlide): string[] {
  const out: string[] = []
  if (!slide.urunAdi.trim()) out.push('Bir ürün seçin ya da ürün adını yazın.')
  if (!slide.baslik.trim() && !slide.vurgu.trim()) out.push('Başlık yazın.')
  if (!isImage(slide.gorsel)) out.push('Fotoğraf ekleyin.')
  if (!slide.dugme.trim()) out.push('Düğme yazısını yazın.')
  if (siteLink(slide.baglanti) === null) out.push('Düğme adresi bu sitenin bir sayfası olmalı; örneğin /urunler.')
  return out
}

/** Ürün seçiliyse sayfası, değilse adıyla arama. */
export const slideProductPath = (slide: VitrinSlide) => slide.urunId
  ? productPath({ id: slide.urunId, urun_adi: slide.urunAdi })
  : `/urunler?q=${encodeURIComponent(slide.urunAdi.toLocaleLowerCase('tr'))}`

/** Ana sayfada görünecekler: gizlenenler ve satıştan kalkan ürünler çıkar, hiç kalmazsa hazır üçlü gösterilir. */
export function visibleSlides(slides: VitrinSlide[], onSale: string[] | null): VitrinSlide[] {
  const shown = slides.filter(slide => slide.aktif && (!slide.urunId || !onSale || onSale.includes(slide.urunId)))
  return shown.length ? shown : DEFAULT_VITRIN
}
