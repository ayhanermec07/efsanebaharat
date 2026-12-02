import { FileText, PackageCheck, Upload, X } from 'lucide-react'
import XmlLogo from './XmlLogo'
import { MAX_XML_ORDER_FILE, SELF_PLATFORM, type XmlOrderFieldsValue, type XmlOrderOptions } from '../lib/xml-order'

// XML müşterisinin pazaryeri siparişi için ortak form: ürün sayfası ve XML Sipariş sayfası kullanır.

function FilePicker({ file, accept, hint, label, onPick, onError }: { file: File | null; accept: string[]; hint: string; label: string; onPick: (file: File | null) => void; onError: (message: string) => void }) {
  return file ? (
    <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-2.5">
      <FileText className="h-5 w-5 shrink-0 text-violet-700" />
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-zinc-900">{file.name}</p><p className="text-xs text-zinc-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p></div>
      <button type="button" onClick={() => onPick(null)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-600 hover:bg-red-50 hover:text-red-700" aria-label={`${label} kaldır`}><X className="h-5 w-5" /></button>
    </div>
  ) : (
    <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-violet-300 bg-violet-50 px-3 py-2 text-center text-sm font-semibold text-violet-800 hover:bg-violet-100">
      <Upload className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{label} seç <span className="font-normal text-violet-700">({hint})</span></span>
      <input type="file" accept={accept.join(',')} className="sr-only" onChange={(event) => {
        const picked = event.target.files?.[0] || null
        event.target.value = ''
        if (!picked) return
        if (!accept.includes(picked.type)) return onError(`Yalnızca ${hint} yükleyebilirsiniz`)
        if (picked.size > MAX_XML_ORDER_FILE) return onError('Dosya en fazla 8 MB olabilir')
        onPick(picked)
      }} />
    </label>
  )
}

const radioCard = (selected: boolean) => `flex min-h-12 min-w-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition ${selected ? 'border-orange-500 bg-orange-50 text-zinc-950 shadow-sm' : 'border-zinc-200 bg-white text-zinc-800 hover:border-orange-300'}`

export default function XmlOrderFields({ options, value, onChange, unitCount, onError }: { options: XmlOrderOptions; value: XmlOrderFieldsValue; onChange: (next: XmlOrderFieldsValue) => void; unitCount: number; onError: (message: string) => void }) {
  const set = <K extends keyof XmlOrderFieldsValue>(key: K, next: XmlOrderFieldsValue[K]) => onChange({ ...value, [key]: next })
  const platform = options.platforms.find((entry) => entry.id === value.platform)
  const isSelf = value.platform === SELF_PLATFORM
  const packagingTotal = options.packaging_fee * Math.max(0, unitCount)

  return (
    <div className="min-w-0 space-y-5 rounded-xl border border-orange-200 bg-orange-50/40 p-3 sm:p-4">
      <fieldset className="min-w-0">
        <legend className="text-xs font-bold uppercase tracking-wide text-zinc-900">Platform seçimi <span className="text-red-600">*</span></legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {options.platforms.map((entry) => (
            <label key={entry.id} className={radioCard(value.platform === entry.id)}>
              <input type="radio" name="xml-platform" value={entry.id} checked={value.platform === entry.id} onChange={() => set('platform', entry.id)} className="h-4 w-4 shrink-0 accent-orange-600" />
              <XmlLogo id={entry.id} label={entry.label} />
              <span className="min-w-0 break-words leading-tight">{entry.label}{entry.pdf_required && <span className="block text-[11px] font-medium text-zinc-500">PDF zorunlu</span>}</span>
            </label>
          ))}
        </div>
        {isSelf && <p className="mt-2 text-xs text-zinc-600"><strong className="text-red-600">Not:</strong> Kendim için siparişlerde barkod gerekmez; ürünler kayıtlı adresinize gönderilir.</p>}
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="text-xs font-bold uppercase tracking-wide text-zinc-900">Kargo seçimi <span className="text-red-600">*</span></legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {options.carriers.map((entry) => (
            <label key={entry.id} className={radioCard(value.carrier === entry.id)}>
              <input type="radio" name="xml-carrier" value={entry.id} checked={value.carrier === entry.id} onChange={() => set('carrier', entry.id)} className="h-4 w-4 shrink-0 accent-orange-600" />
              <XmlLogo id={entry.id} label={entry.label} />
              <span className="min-w-0 break-words">{entry.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {options.packaging_fee > 0 && (
        <label className={radioCard(value.packaging)}>
          <input type="checkbox" checked={value.packaging} onChange={(event) => set('packaging', event.target.checked)} className="h-4 w-4 shrink-0 accent-orange-600" />
          <PackageCheck className="h-5 w-5 shrink-0 text-orange-700" />
          <span className="min-w-0 break-words">Ekstra koruyucu ambalaj (+{options.packaging_fee.toFixed(2)} ₺ / ürün){value.packaging && unitCount > 0 && <span className="block text-xs font-medium text-zinc-600">Bu sipariş için +{packagingTotal.toFixed(2)} ₺</span>}</span>
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0"><span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-zinc-900">Barkod {!isSelf && <span className="text-red-600">*</span>}</span><input value={value.barcode} onChange={(event) => set('barcode', event.target.value)} maxLength={100} placeholder={isSelf ? 'Gerekmez' : 'Kargo kodu'} disabled={isSelf} className="shop-input disabled:cursor-not-allowed disabled:bg-zinc-100" /></label>
        <label className="min-w-0"><span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-zinc-900">Sipariş notu</span><input value={value.note} onChange={(event) => set('note', event.target.value)} maxLength={500} placeholder="Varsa notunuzu yazınız" className="shop-input" /></label>
      </div>

      {platform?.pdf_required && (
        <div className="min-w-0"><p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-zinc-900">{platform.label} kargo etiketi <span className="text-red-600">*</span></p><FilePicker file={value.label} accept={['application/pdf']} hint="PDF, en fazla 8 MB" label="Etiket PDF'i" onPick={(file) => set('label', file)} onError={onError} /></div>
      )}

      <details className="group min-w-0 rounded-lg border border-zinc-200 bg-white p-3">
        <summary className="cursor-pointer text-sm font-semibold text-zinc-800">Müşteri adı ve dekont (isteğe bağlı)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="min-w-0"><span className="mb-1.5 block text-sm font-medium text-zinc-700">Müşteri adı</span><input value={value.firstName} onChange={(event) => set('firstName', event.target.value)} maxLength={80} className="shop-input" placeholder="Örn. Ayşe" /></label>
          <label className="min-w-0"><span className="mb-1.5 block text-sm font-medium text-zinc-700">Müşteri soyadı</span><input value={value.lastName} onChange={(event) => set('lastName', event.target.value)} maxLength={80} className="shop-input" placeholder="Örn. Yılmaz" /></label>
        </div>
        <div className="mt-3"><FilePicker file={value.receipt} accept={['image/jpeg', 'image/png', 'image/webp', 'application/pdf']} hint="JPG, PNG, WEBP veya PDF" label="Dekont" onPick={(file) => set('receipt', file)} onError={onError} /></div>
      </details>
    </div>
  )
}
