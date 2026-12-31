function meta(key: 'name' | 'property', value: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${key}="${value}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(key, value)
    document.head.appendChild(element)
  }
  element.content = content
}

/** Tarif yüklenince sekme başlığı ve paylaşım bilgisi. Dönen işlev sayfadan çıkarken görseli temizler. */
export function applyRecipeSeo(title: string, description: string, image: string | null) {
  document.title = title
  meta('name', 'description', description)
  meta('property', 'og:title', title)
  meta('property', 'og:description', description)
  if (image) meta('property', 'og:image', new URL(image, window.location.origin).href)
  return () => { document.head.querySelector('meta[property="og:image"]')?.remove() }
}
