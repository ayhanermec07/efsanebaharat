import { Link } from 'react-router-dom'
import { ChevronDown, CreditCard, Landmark, MessageCircle, Phone, ShieldCheck } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useHasActiveCampaigns } from '../lib/active-campaigns'
import { useWhatsappNumber } from '../lib/whatsapp'
import { whatsappHref } from '../lib/contact-form'
import { businessInfo } from '../lib/business-info'
import { legalDocuments } from '../lib/legal-documents'
import { Motif } from './Motif'
import SellerInformation from './SellerInformation'
import { SiteImage } from './SiteImage'

export default function Footer() {
  const { user } = useAuth()
  const { logo, siteInfo } = useTheme()
  const hasCampaigns = useHasActiveCampaigns()
  const whatsapp = useWhatsappNumber()
  return <footer className="siteFooter">
    <Motif name="divider" />
    <div className="wrap footGrid">
      <div className="footBrand">
        <Link to="/" className="brand block" aria-label={`${siteInfo.siteName} ana sayfa`}><SiteImage variant="thumb" src={logo.url ?? undefined} alt={siteInfo.siteName} sizes="200px" /></Link>
        <p>Anadolu’nun baharatlarını, bitki çaylarını ve doğal ürünlerini sofranıza taşıyoruz.</p>
        <div className="footContact">
          {businessInfo.phone && <a href={businessInfo.phoneHref}><Phone size={16} aria-hidden="true" />{businessInfo.phone}</a>}
          {whatsapp && <a href={whatsappHref(whatsapp)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden="true" />WhatsApp</a>}
        </div>
      </div>
      <nav aria-label="Keşfet"><h3>Keşfet</h3><Link to="/urunler">Tüm ürünler</Link>{hasCampaigns && <Link to="/kampanyalar">Kampanyalar</Link>}<Link to="/en-cok-satan">Çok satanlar</Link><Link to="/tarifler">Tarif defteri</Link><Link to="/kayit">Bayilik başvurusu</Link></nav>
      <nav aria-label="Yardım"><h3>Yardım</h3><Link to="/bize-ulasin">Bize ulaşın</Link><Link to="/teslimat-kargo">Teslimat ve kargo</Link><Link to="/iade-iptal-cayma">İade ve iptal</Link><Link to="/islem-rehberi">İşlem rehberi</Link></nav>
      <nav aria-label="Hesap"><h3>Hesabım</h3><Link to={user ? '/hesabim' : '/giris'}>{user ? 'Siparişlerim' : 'Giriş yap / Üye ol'}</Link><Link to="/favoriler">Favorilerim</Link><Link to="/sepet">Sepetim</Link></nav>
    </div>
    <div className="wrap footBottom">
      <details><summary>Yasal bilgiler<ChevronDown size={16} aria-hidden="true" /></summary>
        <nav className="legalLinks" aria-label="Yasal ve ticari bilgiler">{legalDocuments.map(document => <Link key={document.path} to={document.path}>{document.title}</Link>)}</nav>
        <div className="seller"><b>Satıcı</b><SellerInformation variant="footer" /></div>
      </details>
      <div className="footPay">
        <span className="cards"><ShieldCheck size={16} aria-hidden="true" />Güvenli ödeme</span>
        <span className="cards"><CreditCard size={16} aria-hidden="true" />Kart</span>
        <span className="cards"><Landmark size={16} aria-hidden="true" />Havale / EFT</span>
        <small>© {new Date().getFullYear()} {siteInfo.siteName}</small>
      </div>
    </div>
  </footer>
}
