import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { toggleFavorite, useFavorites } from '../lib/favorites'
import { productTint } from '../lib/product-tint'
import { displayName, productPath } from '../lib/seo-paths.mjs'
import type { StockStatus } from '../lib/stock-status'
import { getImageUrl } from '../utils/imageUtils'
import type { ImageVariant } from '../utils/media'
import IconButton from './IconButton'
import { Flower } from './Motif'
import { SiteImage } from './SiteImage'

// Fotoğrafı olmayan ya da yüklenemeyen üründe motifli, adlı yer tutucu gösterilir.
export function ProductPhoto({ src, name, small = false, sizes, variant = small ? 'thumb' : 'card', eager = false }: {
  src?: string | null; name: string; small?: boolean; sizes?: string; variant?: ImageVariant; eager?: boolean
}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [src])
  if (!src || failed) return <span className={small ? 'nophoto small' : 'nophoto'} role="img" aria-label={name}><Flower size={small ? 18 : 44} />{!small && <em>{name}</em>}</span>
  return <SiteImage src={getImageUrl(src)} alt={name} variant={variant} sizes={sizes} loading={eager ? 'eager' : 'lazy'} {...(eager && { fetchpriority: 'high' })} className="packshot" onError={() => setFailed(true)} />
}

export function FavoriteButton({ id, name }: { id: string; name: string }) {
  const saved = useFavorites().includes(id)
  return <IconButton label={`${name} ${saved ? 'favorilerden çıkar' : 'favorilere ekle'}`} aria-pressed={saved} onClick={() => toggleFavorite(id)}>
    <Heart size={21} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
  </IconButton>
}

export function StockBadges({ discount, status }: { discount?: number; status: StockStatus }) {
  const low = status.inStock && status.left !== undefined && status.left > 0 && status.left <= 5
  return <div className="badges">
    {!!discount && discount > 0 && <span className="badge deal">%{Math.round(discount)}</span>}
    {status.inStock === false && <span className="badge out">Tükendi</span>}
    {low && <span className="badge low">Son {status.left}</span>}
  </div>
}

export default function ProductArt({ product, src, sizes, discount, status, onOpen, eager, children }: {
  product: { id: string; urun_adi: string; kategoriler?: { kategori_adi?: string } | null }
  src?: string | null; sizes?: string; discount?: number; status: StockStatus; onOpen?: () => void; eager?: boolean; children?: ReactNode
}) {
  const name = displayName(product.urun_adi)
  const photo = <ProductPhoto src={src} name={name} sizes={sizes} eager={eager} variant={onOpen ? 'detail' : 'card'} />
  return <div className={`art ${status.inStock === false ? 'soldout' : ''}`} style={{ '--wash': productTint(product.kategoriler?.kategori_adi) } as CSSProperties}>
    {onOpen
      ? src ? <button type="button" className="artLink" onClick={onOpen} aria-label={`${name} görselini büyük aç`}>{photo}</button> : <span className="artLink">{photo}</span>
      : <Link to={productPath(product)} className="artLink" tabIndex={-1} aria-hidden="true">{photo}</Link>}
    <FavoriteButton id={product.id} name={name} />
    <StockBadges discount={discount} status={status} />
    {children}
  </div>
}
