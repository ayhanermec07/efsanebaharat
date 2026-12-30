import { ChevronDown, FileText, Landmark, Upload, Wallet, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatPrice } from '../lib/currency'
import IconButton from './IconButton'
import XmlLogo from './XmlLogo'
import { MAX_XML_ORDER_FILE, SELF_PLATFORM, type XmlOrderFieldsValue, type XmlOrderOptions } from '../lib/xml-order'

// XML müşterisinin pazaryeri siparişi için ortak form: ürün sayfası ve XML Sipariş sayfası kullanır.

function FilePicker({ file, accept, hint, label, onPick, onError }: { file: File | null; accept: string[]; hint: string; label: string; onPick: (file: File | null) => void; onError: (message: string) => void }) {
  return file ? <div className="upload picked"><FileText size={20} aria-hidden="true" /><span>{file.name}<small>{(file.size / 1024 / 1024).toFixed(2)} MB</small></span><IconButton label={`${label} kaldır`} onClick={() => onPick(null)}><X size={18} aria-hidden="true" /></IconButton></div>
    : <label className="upload"><Upload size={20} aria-hidden="true" /><span>{label} seç <small>{hint}</small></span>
      <input type="file" accept={accept.join(',')} className="sr-only" onChange={event => {
        const picked = event.target.files?.[0] || null
        event.target.value = ''
        if (!picked) return
        if (!accept.includes(picked.type)) return onError(`Yalnızca ${hint} yükleyebilirsiniz`)
        if (picked.size > MAX_XML_ORDER_FILE) return onError('Dosya en fazla 8 MB olabilir')
        onPick(picked)
      }} />
    </label>
}

export default function XmlOrderFields({ options, value, onChange, unitCount, bakiye, eksikBakiye, onError }: { options: XmlOrderOptions; value: XmlOrderFieldsValue; onChange: (next: XmlOrderFieldsValue) => void; unitCount: number; bakiye: number | null; eksikBakiye: number; onError: (message: string) => void }) {
  const set = <K extends keyof XmlOrderFieldsValue>(key: K, next: XmlOrderFieldsValue[K]) => onChange({ ...value, [key]: next })
  const platform = options.platforms.find((entry) => entry.id === value.platform)
  const isSelf = value.platform === SELF_PLATFORM
  const packagingTotal = options.packaging_fee * Math.max(0, unitCount)

  return <div className="form xmlFields">
    <div className="fieldGroup" role="radiogroup" aria-label="Platform seçimi"><b>Platform seçimi</b>
      <div className="choices">{options.platforms.map(entry => <label key={entry.id} className={`choice slim ${value.platform === entry.id ? 'on' : ''}`}>
        <input type="radio" name="xml-platform" value={entry.id} checked={value.platform === entry.id} onChange={() => set('platform', entry.id)} /><XmlLogo id={entry.id} label={entry.label} />
        <span><b>{entry.label}</b>{entry.pdf_required && <small>PDF zorunlu</small>}</span></label>)}</div>
      {isSelf && <p className="hint">Barkod gerekmez; ürünler kayıtlı adresinize gönderilir.</p>}
    </div>
    <div className="fieldGroup" role="radiogroup" aria-label="Kargo seçimi"><b>Kargo seçimi</b>
      <div className="choices">{options.carriers.map(entry => <label key={entry.id} className={`choice slim ${value.carrier === entry.id ? 'on' : ''}`}>
        <input type="radio" name="xml-carrier" value={entry.id} checked={value.carrier === entry.id} onChange={() => set('carrier', entry.id)} /><XmlLogo id={entry.id} label={entry.label} /><span><b>{entry.label}</b></span></label>)}</div>
    </div>
    {options.packaging_fee > 0 && <label className="check"><input type="checkbox" checked={value.packaging} onChange={event => set('packaging', event.target.checked)} /><span>Ekstra koruyucu ambalaj (+{formatPrice(options.packaging_fee)} / ürün){value.packaging && unitCount > 0 && ` · bu sipariş için +${formatPrice(packagingTotal)}`}</span></label>}
    <label>Barkod<input value={value.barcode} onChange={event => set('barcode', event.target.value)} maxLength={100} placeholder={isSelf ? 'Gerekmez' : 'Kargo kodu'} disabled={isSelf} required={!isSelf} /></label>
    <label>Sipariş notu<input value={value.note} onChange={event => set('note', event.target.value)} maxLength={500} placeholder="Varsa notunuzu yazın" /></label>
    {platform?.pdf_required && <div className="fieldGroup"><b>{platform.label} kargo etiketi</b><FilePicker file={value.label} accept={['application/pdf']} hint="PDF, en fazla 8 MB" label="Kargo etiketi" onPick={file => set('label', file)} onError={onError} /></div>}
    {bakiye != null && <div className="fieldGroup" role="radiogroup" aria-label="Ödeme seçimi"><b>Ödeme</b>
      <div className="choices">
        <label className={`choice slim ${value.payment === 'havale' ? 'on' : ''}`}><input type="radio" name="xml-payment" value="havale" checked={value.payment === 'havale'} onChange={() => set('payment', 'havale')} /><Landmark size={20} aria-hidden="true" /><span><b>Havale / EFT</b></span></label>
        <label className={`choice slim ${value.payment === 'bakiye' ? 'on' : ''}`}><input type="radio" name="xml-payment" value="bakiye" checked={value.payment === 'bakiye'} onChange={() => set('payment', 'bakiye')} /><Wallet size={20} aria-hidden="true" /><span><b>Bakiyemden öde</b><small>Bakiyeniz: {formatPrice(bakiye)}</small></span></label></div>
      {value.payment === 'bakiye' && <p className="hint" role="status">{eksikBakiye > 0 ? <>Bakiyeniz bu sipariş için <b>{formatPrice(eksikBakiye)}</b> eksik. <Link to="/bakiyem" className="link">Bakiye yükle</Link></> : 'Tutar sipariş verince bakiyenizden ayrılır. Sipariş onaylanmaz veya iptal edilirse bakiyenize döner.'}</p>}
    </div>}
    <details className="doc"><summary>{value.payment === 'bakiye' ? 'Müşteri adı' : 'Müşteri adı ve dekont'} (isteğe bağlı)<ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="grid gap-3 pb-4"><div className="grid gap-3 sm:grid-cols-2">
        <label>Müşteri adı<input value={value.firstName} onChange={event => set('firstName', event.target.value)} maxLength={80} /></label>
        <label>Müşteri soyadı<input value={value.lastName} onChange={event => set('lastName', event.target.value)} maxLength={80} /></label></div>
        {value.payment === 'havale' && <FilePicker file={value.receipt} accept={['image/jpeg', 'image/png', 'image/webp', 'application/pdf']} hint="JPG, PNG, WEBP veya PDF" label="Dekont" onPick={file => set('receipt', file)} onError={onError} />}</div>
    </details>
  </div>
}
