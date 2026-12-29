import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Motif } from '../components/Motif'
import { markMissingPage } from '../lib/seo'

export default function Bulunamadi() {
  const { pathname } = useLocation()
  useEffect(() => { markMissingPage() }, [pathname])
  return <section className="wrap blockSpace result lost text-center">
    <Motif name="pouch" />
    <h1>Bu sayfa bulunamadı</h1>
    <p>Bağlantı değişmiş veya sayfa kaldırılmış olabilir. Ürünlere göz atarak devam edebilirsiniz.</p>
    <div className="mt-7 flex flex-wrap justify-center gap-3">
      <Link to="/urunler" className="button">Ürünleri gör<ArrowRight size={19} aria-hidden="true" /></Link>
      <Link to="/" className="button ghost">Ana sayfaya dön</Link>
    </div>
  </section>
}
