import { useEffect, useState } from 'react'
import type { CatalogCategory } from '../lib/catalog'
import { imageSources } from '../utils/media'
import { bannerTheme, hasCategoryTheme } from '../lib/category-artwork'
import { Banner } from './Motif'

// Yönetimden tema seçilmişse ya da kategori görseli yoksa motifli başlık, görsel yüklenmişse görselli başlık gösterilir.
export default function CategoryBanner({ category, categories = [category], themeCategoryId = category.id, contentCategory = category }: {
  category: CatalogCategory
  categories?: CatalogCategory[]
  themeCategoryId?: string
  contentCategory?: CatalogCategory
}) {
  const [desktop, setDesktop] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const [failures, setFailures] = useState<Record<string, number>>({})
  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)')
    const update = () => setDesktop(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const src = (desktop ? category.banner_desktop_url : category.banner_mobile_url)?.trim() || ''
  const failed = failures[src] || 0
  if (!src || failed >= 2 || hasCategoryTheme(categories, themeCategoryId, 'banner_temasi')) {
    return <div data-category-banner={category.id}><Banner title={contentCategory.kategori_adi} theme={bannerTheme(categories, themeCategoryId)} /></div>
  }
  const sources = imageSources(src, 'hero', import.meta.env.VITE_MEDIA_BASE_URL || '', import.meta.env.VITE_MEDIA_TRANSFORMS === 'true')
  return <div className="banner photo" data-category-banner={category.id}>
    <div className="bannerText"><h1>{contentCategory.kategori_adi}</h1></div>
    <img key={`${src}:${failed}`} {...(failed ? { src } : sources)} sizes="(min-width: 768px) 50vw, 90vw" alt="" aria-hidden="true" decoding="async"
      onError={() => setFailures(current => ({ ...current, [src]: failed === 0 && sources.src !== src ? 1 : 2 }))} />
  </div>
}
