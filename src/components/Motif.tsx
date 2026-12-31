import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { MOTIF_SIZES, type MotifName } from '../lib/motif-sizes'
import type { ThemeKey } from '../lib/category-artwork'

/**
 * Motif boyu genişlikle değil alanla verilir: CSS'teki --m, eşit alanlı karenin kenarıdır.
 * Genişlik = --m × √(en/boy) olduğundan yan yana duran motifler oranları farklı olsa da eşit büyüklükte görünür.
 */
export function Motif({ name, className = '', eager = false, style }: { name: MotifName; className?: string; eager?: boolean; style?: CSSProperties }) {
  const [width, height] = MOTIF_SIZES[name]
  return <img src={`/artwork/motif/${name}.webp`} width={width} height={height} alt="" aria-hidden="true" decoding="async" {...{ fetchpriority: 'low' }}
    loading={eager ? 'eager' : 'lazy'} data-motif={name} className={`motif ${className}`}
    style={{ '--r': Math.sqrt(width / height).toFixed(4), ...style } as CSSProperties} />
}

export function Flower({ size = 38, className }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="-28 -28 56 56" fill="currentColor" aria-hidden="true" className={className}>
    {Array.from({ length: 8 }, (_, i) => <g key={i} transform={`rotate(${45 * i})`}>
      <path fillRule="evenodd" d="M0-27Q-12-13 0-4Q12-13 0-27 M0-21Q-4-12 0-7Q4-12 0-21" />
      <circle cx="7.5" cy="-18.1" r="1.6" /></g>)}<circle r="2.9" />
  </svg>
}

export function SectionTitle({ children, to, text, id }: { children: ReactNode; to?: string; text?: string; id?: string }) {
  return <div className="sectionTitle flex items-center justify-between gap-2">
    <h2 id={id}><Motif name="bestseller-left" /><span>{children}</span><Motif name="bestseller-right" /></h2>
    {to && <Link className="more" to={to}>{text}<ArrowUpRight size={18} aria-hidden="true" /></Link>}
  </div>
}

// Dalı sağ üstten giren çizimler sol köşede aynalanır; çizimi kenarda kesik olanlar çerçeveye yaslanır.
const MIRRORED = new Set<ThemeKey>(['spice', 'oil', 'soap', 'delight', 'water', 'essence', 'cream', 'molasses', 'vinegar', 'shampoo'])

export function Banner({ title, theme = 'plain', children }: { title: ReactNode; theme?: ThemeKey; children?: ReactNode }) {
  const themed = theme !== 'plain' && theme !== 'spice'
  const left: MotifName = themed ? `${theme}-upper` : 'category-left'
  const right: MotifName = themed ? `${theme}-lower` : 'category-right'
  return <div className={`banner ${themed ? 'themed' : ''}`}>
    <Motif name={left} eager className={`bannerLeft ${themed && MIRRORED.has(theme) ? 'mirrored' : ''}`} />
    <div className="bannerText"><h1>{title}</h1>{children}</div>
    <Motif name={right} eager className={`bannerRight ${MOTIF_SIZES[right][2].includes('r') ? 'flush' : ''}`} />
  </div>
}

/** `page`: ekranın tek başlığıysa h1 olur. */
export function Empty({ title, children, icon, page }: { title: ReactNode; children?: ReactNode; icon?: ReactNode; page?: boolean }) {
  const Heading = page ? 'h1' : 'h2'
  return <div className="empty text-center">{icon ?? <Flower />}<Heading>{title}</Heading>{children}</div>
}
