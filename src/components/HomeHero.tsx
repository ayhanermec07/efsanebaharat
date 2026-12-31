import { useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { STORE_HEADING } from '../lib/seo'
import { slideProductPath, type VitrinSlide } from '../lib/vitrin'
import IconButton from './IconButton'
import { Flower, Motif } from './Motif'
import { SiteImage } from './SiteImage'

const HERO_SIZES = '(max-width: 880px) 530px, 840px'

// On altı dilimli yaldızlı çerçeve; fotoğraf aynı eğriyle kesilir.
function lobes(radius: number, depth: number) {
  const dot = (angle: number, r: number) => [50 + Math.cos(angle) * r, 50 + Math.sin(angle) * r].map(value => value.toFixed(3)).join(' ')
  const step = Math.PI / 8
  return `M${dot(0, radius)}${Array.from({ length: 16 }, (_, i) => `Q${dot((i + .5) * step, radius + depth)} ${dot((i + 1) * step, radius)}`).join('')}Z`
}

/** `pending`: ayarlar okunurken yer korunur, içerik gösterilmez. */
export default function HomeHero({ slides, pending = false }: { slides: VitrinSlide[]; pending?: boolean }) {
  const [index, setIndex] = useState(0)
  const start = useRef<number | null>(null)
  const at = index % slides.length
  const slide = slides[at]
  const floral = slide.motif === 'cicek'
  const many = slides.length > 1
  const productLink = slideProductPath(slide)
  // Hazır fotoğrafların mobil için küçük kopyası da vardır.
  const ready = slide.gorsel.match(/^(\/artwork\/vitrin\/[a-z]+)1392\.webp$/)?.[1]
  // Uzun başlık küçülerek sığar; hazır başlıkların boyu değişmez.
  const size = Math.min(1, 13.1 / Math.max(slide.baslik.length, slide.vurgu.length * 1.09, 1))
  const change = (direction: number) => setIndex((at + direction + slides.length) % slides.length)
  return <section aria-roledescription="karusel" aria-label="Vitrin" className="hero" aria-busy={pending || undefined} style={{ '--bg': slide.yerlesim === 'sigdir' ? '#fdf6e6' : '#311406' } as CSSProperties}
    onTouchStart={event => { start.current = event.touches[0].clientX }}
    onTouchEnd={event => {
      if (start.current === null || !many) return
      const distance = event.changedTouches[0].clientX - start.current
      start.current = null
      if (Math.abs(distance) > 60) change(distance < 0 ? 1 : -1)
    }}>
    <h1 className="sr-only">{STORE_HEADING}</h1>
    <div className={`wrap ${pending ? 'invisible' : ''}`}>
      <div className="copy" aria-live="polite">
        <div className="label"><i /><Flower size={19} /> Anadolu’dan sofranıza <i /></div>
        <h2 className="heroTitle">{slide.baslik && <span className="block" style={{ fontSize: `${size}em` }}>{slide.baslik}</span>}{slide.vurgu && <em style={{ fontSize: `${1.09 * size}em` }}>{slide.vurgu}</em>}</h2>
        {slide.metin && <p>{slide.metin}</p>}
        <Link className="button" to={slide.baglanti || productLink}>{slide.dugme}<ArrowRight size={21} aria-hidden="true" /></Link>
      </div>
      <div className="stage">
        <div className={`medallion ${floral ? 'floral' : ''}`}>
          <svg className="filigree" viewBox="0 0 100 100" aria-hidden="true">
            <defs><clipPath id="vitrin-kesim" clipPathUnits="objectBoundingBox"><path transform="scale(.01)" d={lobes(42.4, 6.6)} /></clipPath></defs>
            <circle cx="50" cy="50" r="48" fill="#f8efd9" stroke="#b58642" strokeWidth=".15" />
            <circle cx="50" cy="50" r="47.25" fill="none" stroke="#b58642" strokeWidth=".22" strokeDasharray=".25 .65" />
            <path d={lobes(43.3, 6.6)} fill="#a57134" stroke="#ba914e" strokeWidth=".15" />
            <path d={lobes(42.95, 6.6)} fill="#fff7e5" />
            {Array.from({ length: 16 }, (_, i) => <g key={i} transform={`rotate(${i * 22.5} 50 50)`} fill="#ae8139"><path d="M50 3.1l.62 1.35L50 6.1l-.62-1.65z" /><circle cx="50" cy=".8" r=".47" /></g>)}
          </svg>
          <picture key={slide.id} className={slide.yerlesim === 'sigdir' ? 'fit' : undefined}>
            {ready && <source media="(max-width: 880px)" srcSet={`${ready}720.webp`} />}
            <SiteImage src={slide.gorsel} variant="hero" sizes={HERO_SIZES} loading="eager" alt={slide.urunAdi} style={slide.yerlesim === 'sigdir' ? { scale: String(slide.buyukluk / 100) } : { objectPosition: `${slide.konum}% ${slide.konum}%` }} />
          </picture>
          {slide.motif !== 'yok' && <>
            <Motif name={floral ? 'home-left' : 'bestseller-left'} className="over" eager />
            <Motif name={floral ? 'bestseller-left' : 'bestseller-right'} className="under" eager />
          </>}
        </div>
        <div className="controls flex items-center">
          {many && <IconButton label="Önceki görsel" onClick={() => change(-1)}><ArrowLeft size={18} aria-hidden="true" /></IconButton>}
          <Link to={productLink} className="spot"><span>{slide.urunAdi}</span><ArrowUpRight size={16} aria-hidden="true" /></Link>
          {many && <IconButton label="Sonraki görsel" onClick={() => change(1)}><ArrowRight size={18} aria-hidden="true" /></IconButton>}
        </div>
      </div>
    </div>
  </section>
}
