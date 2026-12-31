import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import Urunler from './Urunler'
import Bulunamadi from './Bulunamadi'
import { getCategoryPath } from '../lib/category-hierarchy'
import type { CatalogCategory } from '../lib/catalog'
import { categoryIdFromSlug, categoryPathMap } from '../lib/seo-paths.mjs'
import { categoryAbout, categoryDescription, categoryTitle } from '../lib/seo'
import { embeddedData } from '../lib/embedded-data'
import { sharedCategories } from '../lib/use-categories'

function setMeta(key: 'name' | 'property', value: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${key}="${value}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(key, value)
    document.head.appendChild(element)
  }
  element.content = content
}

const BREADCRUMB_ID = 'category-breadcrumb-jsonld'

// /kategori/<slug>: Google'a açık kategori sayfası. Ürün listesi Urunler bileşeniyle aynıdır.
export default function KategoriSayfasi() {
  const { slug } = useParams()
  const [categories, setCategories] = useState<CatalogCategory[] | null>(() => embeddedData<CatalogCategory[]>('kategori-listesi'))
  const [fresh, setFresh] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    sharedCategories()
      .then(data => { if (active) { setCategories(data); setFresh(true) } })
      .catch(() => { if (active) { setFailed(true); setFresh(true) } })
    return () => { active = false }
  }, [])

  const categoryId = useMemo(() => categories ? categoryIdFromSlug(categories, slug) : null, [categories, slug])
  const category = categories?.find(c => c.id === categoryId) || null

  useEffect(() => {
    if (!category || !categories) return
    const title = categoryTitle(category.kategori_adi)
    const description = categoryDescription(category.kategori_adi, categoryAbout(category.kategori_adi, category.aciklama))
    document.title = title
    setMeta('name', 'description', description)
    setMeta('property', 'og:title', title)
    setMeta('property', 'og:description', description)
    const paths = categoryPathMap(categories)
    const origin = window.location.origin
    const trail = getCategoryPath(categories, category.id)
    const items = [{ name: 'Ana sayfa', item: new URL('/', origin).href },
      ...trail.map(c => ({ name: c.kategori_adi, item: new URL(paths.get(c.id) || '/urunler', origin).href }))]
    let script = document.getElementById(BREADCRUMB_ID) as HTMLScriptElement | null
    if (!script) {
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.id = BREADCRUMB_ID
      document.head.appendChild(script)
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: items.map((entry, index) => ({ '@type': 'ListItem', position: index + 1, name: entry.name, item: entry.item }))
    })
    return () => { document.getElementById(BREADCRUMB_ID)?.remove() }
  }, [category, categories])

  // Gömülü listede bulunan kategori beklemeden açılır; bulunamayan için güncel liste beklenir.
  if (failed && !category) return <Urunler />
  if (!categories || (!category && !fresh)) return <div className="min-h-screen py-12 text-center text-brand-muted" role="status">Yükleniyor...</div>
  if (!category) return <Bulunamadi />
  return <Urunler key={category.id} routeCategory={category} />
}
