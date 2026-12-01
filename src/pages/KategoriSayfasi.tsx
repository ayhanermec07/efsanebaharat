import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import Urunler from './Urunler'
import Bulunamadi from './Bulunamadi'
import { getCategoryPath, loadCategories } from '../lib/category-hierarchy'
import type { CatalogCategory } from '../lib/catalog'
import { categoryIdFromSlug, categoryPathMap } from '../lib/seo-paths.mjs'
import { categoryDescription, categoryTitle } from '../lib/seo'
import { publicSupabase } from '../lib/supabase'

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
  const [categories, setCategories] = useState<CatalogCategory[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    loadCategories(publicSupabase, true)
      .then(data => { if (active) setCategories(data) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [])

  const categoryId = useMemo(() => categories ? categoryIdFromSlug(categories, slug) : null, [categories, slug])
  const category = categories?.find(c => c.id === categoryId) || null

  useEffect(() => {
    if (!category || !categories) return
    const title = categoryTitle(category.kategori_adi)
    const description = categoryDescription(category.kategori_adi, category.aciklama)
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

  if (failed) return <Urunler />
  if (!categories) return <div className="py-12 text-center text-brand-muted">Yükleniyor...</div>
  if (!categoryId) return <Bulunamadi />
  const about = category?.aciklama?.trim()
  return (
    <>
      <Urunler key={categoryId} routeCategoryId={categoryId} />
      {about && (
        <section aria-labelledby="category-about" className="mt-10 min-w-0 rounded-2xl border border-brand-line bg-brand-paper p-4 sm:p-6">
          <h2 id="category-about" className="text-base font-semibold text-brand-ink sm:text-lg">
            {category.kategori_adi} hakkında
          </h2>
          <p className="mt-2 max-w-3xl whitespace-pre-line break-words text-sm leading-6 text-brand-muted">{about}</p>
        </section>
      )}
    </>
  )
}
