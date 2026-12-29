import { useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { STORE_HEADING } from '../lib/seo'
import IconButton from './IconButton'
import { Flower, Motif } from './Motif'

const slides = [
  { photo: 'biber', bg: '#400d0d', title: 'Bir tutam', accent: 'Efsane.', text: 'Pul biberin ateşinden kekiğin ferahlığına, sofranıza yakışan baharatları keşfedin.', to: '/kategori/baharatlar', cta: 'Baharatları keşfet', product: 'Pul Biber', search: 'pul biber' },
  { photo: 'zerdecal', bg: '#311406', title: 'Sofranın', accent: 'altın rengi.', text: 'Bir kaşık zerdeçalla pilavınıza sıcak bir renk, çorbanıza topraksı bir tat katın.', to: '/tarif/zerdecalli-bademli-pilav', cta: 'Zerdeçallı pilav tarifi', product: 'Zerdeçal', search: 'zerdeçal' },
  { photo: 'gul', bg: '#141a09', title: 'Fincanda', accent: 'gül kokusu.', text: 'Sıcak suda usulca açılan goncalarla çay saatine çiçek kokuları eşlik etsin.', to: '/kategori/bitki-caylari', cta: 'Bitki çaylarını keşfet', product: 'Gonca Gül', search: 'gonca gül' },
]

// On altı dilimli yaldızlı çerçeve; fotoğraf aynı eğriyle kesilir.
function lobes(radius: number, depth: number) {
  const dot = (angle: number, r: number) => [50 + Math.cos(angle) * r, 50 + Math.sin(angle) * r].map(value => value.toFixed(3)).join(' ')
  const step = Math.PI / 8
  return `M${dot(0, radius)}${Array.from({ length: 16 }, (_, i) => `Q${dot((i + .5) * step, radius + depth)} ${dot((i + 1) * step, radius)}`).join('')}Z`
}

export default function HomeHero() {
  const [index, setIndex] = useState(0)
  const start = useRef<number | null>(null)
  const slide = slides[index]
  const floral = slide.photo === 'gul'
  const change = (direction: number) => setIndex((index + direction + slides.length) % slides.length)
  return <section aria-roledescription="karusel" aria-label="Vitrin" className="hero" style={{ '--bg': slide.bg } as CSSProperties}
    onTouchStart={event => { start.current = event.touches[0].clientX }}
    onTouchEnd={event => {
      if (start.current === null) return
      const distance = event.changedTouches[0].clientX - start.current
      start.current = null
      if (Math.abs(distance) > 60) change(distance < 0 ? 1 : -1)
    }}>
    <h1 className="sr-only">{STORE_HEADING}</h1>
    <div className="wrap">
      <div className="copy" aria-live="polite">
        <div className="label"><i /><Flower size={19} /> Anadolu’dan sofranıza <i /></div>
        <h2 className="heroTitle">{slide.title}<em>{slide.accent}</em></h2>
        <p>{slide.text}</p>
        <Link className="button" to={slide.to}>{slide.cta}<ArrowRight size={21} aria-hidden="true" /></Link>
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
          <picture key={slide.photo}>
            <source media="(max-width: 880px)" srcSet={`/artwork/vitrin/${slide.photo}720.webp`} />
            <img src={`/artwork/vitrin/${slide.photo}1392.webp`} width="1392" height="928" alt={slide.product} />
          </picture>
          <Motif name={floral ? 'home-left' : 'bestseller-left'} className="over" eager />
          <Motif name={floral ? 'bestseller-left' : 'bestseller-right'} className="under" eager />
        </div>
        <div className="controls flex items-center">
          <IconButton label="Önceki görsel" onClick={() => change(-1)}><ArrowLeft size={18} aria-hidden="true" /></IconButton>
          <Link to={`/urunler?q=${encodeURIComponent(slide.search)}`} className="spot">{slide.product}<ArrowUpRight size={16} aria-hidden="true" /></Link>
          <IconButton label="Sonraki görsel" onClick={() => change(1)}><ArrowRight size={18} aria-hidden="true" /></IconButton>
        </div>
      </div>
    </div>
  </section>
}
