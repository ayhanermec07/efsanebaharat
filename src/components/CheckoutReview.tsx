import { ChevronDown, Download } from 'lucide-react'
import { COMMERCE_DOCUMENT_TITLES, downloadOrderDocument, type CheckoutReview as Review } from '../lib/commerce'
import { formatPrice } from '../lib/currency'

export default function CheckoutReview({ review, accepted, onAccept }: { review: Review; accepted: boolean; onAccept: (accepted: boolean) => void }) {
  const s = review.snapshot
  const totals = [['Ürünler', s.totals.subtotal], ...(Number(s.totals.discount) > 0 ? [['İndirim', -s.totals.discount] as const] : []), ['Kargo', s.totals.shipping_fee], ['Ödenecek toplam', s.totals.total]] as const
  return <section aria-label="Sipariş ön bilgilendirmesi" className="reviewBox">
    <h3>Siparişinizi inceleyin</h3>
    <p className="break-words">{s.buyer.name}<br />{s.buyer.address}<br />{s.buyer.phone}</p>
    <dl>{totals.map(([label, value], index) => <div key={label} className={index === totals.length - 1 ? 'total' : ''}><dt>{label}</dt><dd>{formatPrice(Number(value))}</dd></div>)}</dl>
    <p className="hint">Fiyatlara KDV dahildir. {s.payment_method === 'havale' ? 'Sipariş, havale/EFT ile ödeme yükümlülüğü doğurur; tahsilat banka hesabında doğrulanır.' : s.payment_method === 'bakiye' ? 'Siparişi onayladığınızda toplam tutar bakiyenizden düşer.' : 'Sipariş ödeme yükümlülüğü doğurur.'}</p>
    {Object.entries(s.documents).map(([key, text]) => <details key={key} className="doc"><summary>{COMMERCE_DOCUMENT_TITLES[key] || key}<ChevronDown size={18} aria-hidden="true" /></summary><p className="docText">{text}</p></details>)}
    <button type="button" onClick={() => downloadOrderDocument(s)} className="textBtn"><Download size={16} aria-hidden="true" />Bilgilendirme kopyasını indir</button>
    <label className="check"><input type="checkbox" checked={accepted} onChange={event => onAccept(event.target.checked)} /><span>{s.audience === 'b2c' ? 'Ön bilgilendirme formunu ve mesafeli satış sözleşmesini okuyup teyit ediyorum.' : 'Ticari satış koşullarını ve sipariş bilgilerini okuyup kabul ediyorum.'}</span></label>
  </section>
}
