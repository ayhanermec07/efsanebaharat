import { useCallback, useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Banner, Empty } from '../components/Motif'
import Shelf, { ShelfSkeleton } from '../components/Shelf'
import { useAuth } from '../contexts/AuthContext'
import { loadBestsellers } from '../lib/storefront-products'

const RAF_BOYUTU = 20

export default function EnCokSatan() {
  const { user, musteriData } = useAuth()
  const [urunler, setUrunler] = useState<any[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const customerType = musteriData?.musteri_tipi
  const viewer = user?.id

  const load = useCallback(async () => {
    setState('loading')
    try {
      setUrunler(await loadBestsellers(RAF_BOYUTU, customerType))
      setState('ready')
    } catch (error) {
      console.error('Ürünler yüklenirken hata:', error)
      setUrunler([])
      setState('error')
    }
    // Oturum değişince fiyatlar yeniden yetkilendirilerek alınır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerType, viewer])
  useEffect(() => { void load() }, [load])

  return <section className="wrap catalog blockSpace">
    <Banner title="Çok satanlar" />
    <p className="lead text-center">Müşterilerimizin en çok tercih ettiği ve öne çıkardığımız ürünler.</p>
    {state === 'loading' ? <ShelfSkeleton />
      : state === 'error' ? <Empty title="Ürünler yüklenemedi"><p>Bağlantıyı kontrol edip tekrar deneyin.</p><button type="button" className="button" onClick={() => { void load() }}><RotateCcw size={18} aria-hidden="true" />Tekrar dene</button></Empty>
      : urunler.length === 0 ? <Empty title="Henüz ürün yok"><p>Bu raf için gösterilecek ürün bulunamadı.</p><Link className="button" to="/urunler">Tüm ürünleri gör</Link></Empty>
      : <Shelf eager products={urunler} ranked />}
  </section>
}
