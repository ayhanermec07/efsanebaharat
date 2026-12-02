import { useState } from 'react'
import { Home } from 'lucide-react'
import { SELF_PLATFORM, xmlLogoUrl } from '../lib/xml-order'

/** Pazaryeri / kargo logosu; logo yoksa veya yüklenemezse baş harf rozeti. */
export default function XmlLogo({ id, label }: { id: string; label: string }) {
  const [broken, setBroken] = useState(false)
  const src = xmlLogoUrl(id)
  const box = 'flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-white'
  if (id === SELF_PLATFORM) return <span className={`${box} text-orange-700`} aria-hidden="true"><Home className="h-4 w-4" /></span>
  if (src && !broken) return <span className={box} aria-hidden="true"><img src={src} alt="" width={28} height={28} loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-contain p-0.5" /></span>
  const initials = label.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('tr-TR')
  return <span className={`${box} bg-zinc-100 text-[10px] font-bold text-zinc-700`} aria-hidden="true">{initials || '?'}</span>
}
