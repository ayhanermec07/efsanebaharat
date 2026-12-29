import type { ButtonHTMLAttributes } from 'react'

export default function IconButton({ label, className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" className={`icon ${className}`} aria-label={label} title={label} {...props}>{children}</button>
}
