import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Heart, RotateCcw } from 'lucide-react'
import { Banner, Empty } from '../components/Motif'
import Shelf, { ShelfSkeleton } from '../components/Shelf'
import { useAuth } from '../contexts/AuthContext'
import { useFavorites } from '../lib/favorites'
import { loadProductsByIds } from '../lib/storefront-products'

export default function Favoriler() {
  const { user, musteriData } = useAuth()
  const favorites = useFavorites()
  const [initial] = useState(favorites)
  const [products, setProducts] = useState<any[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const customerType = musteriData?.musteri_tipi

  useEffect(() => {
    let active = true
    setState('loading')
    loadProductsByIds(initial, customerType).then(
      rows => { if (active) { setProducts(rows); setState('ready') } },
      error => { console.error('Favoriler yüklenemedi:', error); if (active) setState('error') },
    )
    return () => { active = false }
  }, [initial, customerType, user?.id, attempt])
  const shown = products.filter(product => favorites.includes(product.id))

  return <section className="wrap catalog blockSpace">
    <Banner title="Favorilerim" />
    <p className="lead text-center">Kalbe dokunduğunuz ürünler bu cihazda saklanır.</p>
    {state === 'loading' && favorites.length > 0 ? <ShelfSkeleton count={Math.min(favorites.length, 8)} />
      : state === 'error' ? <Empty title="Favoriler yüklenemedi"><p>Bağlantıyı kontrol edip tekrar deneyin.</p><button type="button" className="button" onClick={() => setAttempt(value => value + 1)}><RotateCcw size={18} aria-hidden="true" />Tekrar dene</button></Empty>
      : shown.length === 0 ? <Empty icon={<Heart size={38} aria-hidden="true" />} title="Henüz favori ürününüz yok"><p>Beğendiğiniz ürünün üzerindeki kalbe dokunun, burada toplansın.</p><Link className="button" to="/urunler">Tüm ürünleri gör<ArrowRight size={19} aria-hidden="true" /></Link></Empty>
      : <Shelf products={shown} />}
  </section>
}
