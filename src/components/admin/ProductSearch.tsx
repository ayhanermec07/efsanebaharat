import { useState } from 'react'
import type { AdminProduct } from '../../lib/admin-product-list'
import { displayName } from '../../lib/seo-paths.mjs'
import { SiteImage } from '../SiteImage'

const field = 'min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'
const lower = (text: string) => text.toLocaleLowerCase('tr')

/** Yönetim ekranlarında ürün adı veya markasıyla arama; seçilen ürünü geri verir. */
export function ProductSearch({ products, onPick }: { products: AdminProduct[]; onPick: (product: AdminProduct) => void }) {
  const [search, setSearch] = useState('')
  const words = lower(search).split(/\s+/).filter(Boolean)
  const found = words.length ? products.filter(product => words.every(word => lower(`${product.urun_adi} ${product.marka}`).includes(word))).sort((a, b) => Number(b.aktif_durum) - Number(a.aktif_durum)).slice(0, 8) : []
  const pick = (product: AdminProduct) => { onPick(product); setSearch('') }
  return <div className="grid min-w-0 gap-2">
    <input className={field} type="search" aria-label="Ürün ara" placeholder="Ürün ara: adını yazın" value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      if (found[0]) pick(found[0])
    }} />
    {words.length > 0 && <ul className="grid overflow-hidden rounded-lg border border-gray-200">{found.map(product => <li key={product.id}><button type="button" onClick={() => pick(product)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50">
      <SiteImage variant="thumb" src={product.gorsel || ''} alt="" sizes="40px" className="h-10 w-10 shrink-0 rounded object-contain" />
      <span className="min-w-0 break-words">{displayName(product.urun_adi)}{product.marka && ` (${displayName(product.marka)})`}{!product.aktif_durum && ' · satışta değil'}</span></button></li>)}
      {!found.length && <li className="p-3 text-sm text-gray-600">Ürün bulunamadı.</li>}</ul>}
  </div>
}
