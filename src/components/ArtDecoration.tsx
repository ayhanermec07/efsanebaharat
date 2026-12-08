import '../styles/support.css'

type ArtKind = 'pouch' | 'envelope-open' | 'envelope-closed' | 'parcel' | 'divider' | 'leaf' | 'footer-brand' | 'footer-left' | 'footer-right' | 'bestseller-left' | 'bestseller-right' | 'category-left' | 'category-right' | 'home-left' | 'home-right' | 'coupon'

const optimizedArt = new Set<ArtKind>(['home-left', 'home-right', 'bestseller-left', 'bestseller-right',
  'category-left', 'category-right', 'footer-left', 'footer-right', 'footer-brand', 'divider'])

export function ArtDecoration({ kind, className = '' }: { kind: ArtKind; className?: string }) {
  const stem = `/artwork/transparent/${kind}`
  const home = kind.startsWith('home-')
  const compact = optimizedArt.has(kind) ? `${stem}-320.webp` : undefined
  return <img src={`${stem}.png`} srcSet={home ? `${compact} 320w, ${stem}-640.webp 640w` : compact} sizes={home ? '(min-width: 768px) 38vw, 40vw' : undefined}
    alt="" aria-hidden="true" decoding="async" loading={home ? 'eager' : 'lazy'}
    data-transparent-artwork={kind} className={`art-decoration art-decoration--${kind} ${className}`} />
}
