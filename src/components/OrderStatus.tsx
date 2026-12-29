import { useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import toast from 'react-hot-toast'

export type StatusTone = 'wait' | 'prep' | 'ship' | 'done' | 'stop' | 'off'
export const Status = ({ tone, children }: { tone: StatusTone; children: ReactNode }) => <span className={`status ${tone}`}>{children}</span>

export function CopyButton({ text, label = 'Kopyala', ariaLabel }: { text: string; label?: string; ariaLabel?: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Kopyalanamadı. Metni seçerek kopyalayabilirsiniz.')
    }
  }
  return <button type="button" className="copyBtn" aria-label={ariaLabel} onClick={() => { void copy() }}>
    {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}<span aria-live="polite">{copied ? 'Kopyalandı' : label}</span>
  </button>
}
