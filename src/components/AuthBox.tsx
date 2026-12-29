import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeOff, type LucideIcon } from 'lucide-react'
import IconButton from './IconButton'

export default function AuthBox({ icon: Icon, title, lead, wide = false, children }: { icon: LucideIcon; title: string; lead?: ReactNode; wide?: boolean; children?: ReactNode }) {
  return <section className="wrap blockSpace auth"><div className={`authBox ${wide ? 'wide' : ''}`}>
    <span className="seal"><Icon size={26} aria-hidden="true" /></span><h1>{title}</h1>{lead && <p>{lead}</p>}{children}
  </div></section>
}

export function PasswordField({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false)
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label><span className="pw"><input id={id} {...input} type={show ? 'text' : 'password'} />
    <IconButton label={show ? 'Şifreyi gizle' : 'Şifreyi göster'} onClick={() => setShow(value => !value)}>{show ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}</IconButton></span></div>
}
