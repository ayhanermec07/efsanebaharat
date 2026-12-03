import { Link } from 'react-router-dom'
import { CreditCard, Landmark, MessageCircle, Phone, ShieldCheck } from 'lucide-react'
import { useHasActiveCampaigns } from '../lib/active-campaigns'
import { useWhatsappNumber } from '../lib/whatsapp'
import { whatsappHref } from '../lib/contact-form'
import { businessInfo } from '../lib/business-info'
import { ArtDecoration } from './ArtDecoration'
import SellerInformation from './SellerInformation'
import { legalDocuments } from '../lib/legal-documents'

const baseColumns = [
  { title:'Keşfet', links:[['Tüm Ürünler','/urunler'],['En Çok Satanlar','/en-cok-satan'],['Kampanyalar','/kampanyalar'],['Bayilik Başvurusu','/kayit']] },
  { title:'Yardım', links:[['İletişim','/bize-ulasin'],['Sipariş Rehberi','/islem-rehberi'],['Kargo ve Teslimat','/teslimat-kargo'],['İade ve Değişim','/iade-iptal-cayma']] },
  { title:'Hesabım', links:[['Hesabım','/hesabim'],['Siparişlerim','/hesabim'],['Sepetim','/sepet']] },
]

export default function Footer() {
  const hasCampaigns = useHasActiveCampaigns()
  const whatsapp = useWhatsappNumber()
  const columns = baseColumns.map(column => ({ ...column, links: column.links.filter(([, to]) => to !== '/kampanyalar' || hasCampaigns) }))
  return <footer className="support-footer mt-auto text-brand-ink">
    <div className="footer-art-separator" aria-hidden="true">
      <span /><ArtDecoration kind="divider" className="support-footer-divider" /><span />
    </div>
    <div className="footer-main">
      <ArtDecoration kind="footer-left" className="support-footer-corner support-footer-left" />
      <ArtDecoration kind="footer-right" className="support-footer-corner" />
      <div className="footer-columns">
        <Link to="/" className="footer-brand" aria-label="Efsane Baharat ana sayfa">
          <ArtDecoration kind="footer-brand" className="footer-brand-illustration" />
          <span className="footer-brand-name">EFSANE BAHARAT</span>
          <span className="footer-brand-rule" aria-hidden="true"><i /><span>✻</span><i /></span>
          <span className="footer-brand-tagline">Sofranıza bir tutam lezzet</span>
        </Link>
        {columns.map(column=><nav key={column.title} aria-label={column.title} className="footer-link-column">
          <h3>{column.title}</h3>
          <ul>{column.links.map(([label,to])=><li key={label}><Link to={to}>{label}</Link></li>)}</ul>
        </nav>)}
      </div>
    </div>
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 border-t border-brand-line/60 px-4 py-4 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <ul className="flex flex-wrap items-center gap-2" aria-label="Ödeme seçenekleri">
        <li className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-brand-line bg-white/70 px-2.5 font-semibold"><CreditCard className="h-4 w-4" aria-hidden="true" />Kredi / Banka Kartı</li>
        <li className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-brand-line bg-white/70 px-2.5 font-semibold"><Landmark className="h-4 w-4" aria-hidden="true" />Havale / EFT</li>
        <li className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-brand-line bg-white/70 px-2.5 font-semibold"><ShieldCheck className="h-4 w-4" aria-hidden="true" />PayTR güvenli ödeme</li>
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        {businessInfo.phone && <a href={businessInfo.phoneHref} className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 font-semibold hover:bg-brand-soft"><Phone className="h-4 w-4" aria-hidden="true" />{businessInfo.phone}</a>}
        {whatsapp && <a href={whatsappHref(whatsapp)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 font-semibold text-green-800 hover:bg-brand-soft"><MessageCircle className="h-4 w-4" aria-hidden="true" />WhatsApp</a>}
      </div>
    </div>
    <div className="footer-bottom">
      <span>© {new Date().getFullYear()} Efsane Baharat</span>
      <div className="footer-bottom-links">
        <Link to="/gizlilik">Gizlilik</Link>
        <details className="footer-legal">
          <summary>Yasal bilgiler</summary>
          <div className="footer-legal-panel">
            <nav aria-label="Yasal ve ticari bilgiler"><ul>{legalDocuments.map(document=><li key={document.path}><Link to={document.path}>{document.title}</Link></li>)}</ul></nav>
            <SellerInformation variant="footer" />
          </div>
        </details>
      </div>
    </div>
  </footer>
}
