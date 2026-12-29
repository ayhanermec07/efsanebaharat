import { useEffect, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import IconButton from './IconButton'

// Adet kutusu: düğmelerle veya yazarak değiştirilir; en az miktarın altına inmez.
export default function Quantity({ value, min = 1, disabled = false, label = 'Miktar', onChange }: { value: number; min?: number; disabled?: boolean; label?: string; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => { setDraft(String(value)) }, [value])
  const commit = () => {
    const next = Number(draft.replace(',', '.'))
    if (Number.isFinite(next) && next >= min && next !== value) onChange(next)
    else setDraft(String(value))
  }
  return <div className="qty" role="group" aria-label={label}>
    <IconButton label={`${label} azalt`} disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - 1))}><Minus size={16} aria-hidden="true" /></IconButton>
    <input inputMode="decimal" aria-label={label} value={draft} disabled={disabled} onChange={event => setDraft(event.target.value)} onBlur={commit}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit() } }} />
    <IconButton label={`${label} artır`} disabled={disabled} onClick={() => onChange(value + 1)}><Plus size={16} aria-hidden="true" /></IconButton>
  </div>
}
