import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ChevronDown, Minus, Plus, ShoppingBag } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useSepet } from '../contexts/SepetContext'
import { kademeliIskontoUygula } from '../utils/iskonto'
import { formatPrice } from '../lib/currency'
import { selectCurrentVariant } from '../lib/product-variants'
import { canSeePrices } from '../lib/price-visibility'
import { displayName, productPath } from '../lib/seo-paths.mjs'
import { useStockStatus } from '../lib/stock-status'
import { getImageUrl } from '../utils/imageUtils'
import { akilliBirimGoster } from '../utils/birimDonusturucu'
import IconButton from './IconButton'
import PriceLocked from './PriceLocked'
import ProductArt from './ProductArt'

interface UrunKartProps {
  urun: any
  imageSizes?: string
  rank?: number
  eager?: boolean
  kampanya?: {
    indirim_tipi: 'yuzde' | 'tutar'
    indirim_degeri: number
  } | null
}

const CARD_SIZES = '(min-width: 1500px) 325px, (min-width: 1024px) 21vw, (min-width: 768px) 28vw, 44vw'

export default function UrunKart({ urun, kampanya, imageSizes = CARD_SIZES, rank, eager }: UrunKartProps) {
  const { user, isAdmin, musteriData, grupIskontoOrani, ozelIskontoOrani } = useAuth()
  const { sepeteEkle, miktarGuncelle, sepetItems, bekleyenStoklar } = useSepet()
  const [selection, setSelection] = useState<{ scope: string; id: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const pending = useRef(false)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  // Hesap veya müşteri tipi değişince eski paket seçimi taşınmaz.
  const scope = `${urun.id}:${user?.id || 'guest'}:${isAdmin}:${musteriData?.musteri_tipi || ''}`
  const stocks = useMemo(() => (urun.urun_stoklari || []).filter((stock: any) => Number.isFinite(Number(stock.fiyat)) && Number(stock.fiyat) > 0), [urun])
  const stock = selectCurrentVariant<any>(stocks, selection?.scope === scope ? selection.id : null)
  const status = useStockStatus(stock)
  const line = stock && sepetItems.find((item: any) => item.stok_varyant_id === stock.id)
  const busy = adding || Boolean(stock && bekleyenStoklar.has(stock.id))
  const minimum = Number(stock?.min_siparis_miktari) || 1
  const image = urun.urun_gorselleri?.[0]?.gorsel_url || urun.ana_gorsel_url
  const name = displayName(urun.urun_adi)
  const pack = (row: any) => akilliBirimGoster(row.birim_adedi || 1, row.birim_adedi_turu || row.birim_turu)
  const showPrice = canSeePrices({ isAdmin, musteriTipi: musteriData?.musteri_tipi })
  const price = useMemo(() => {
    const raw = Number(stock?.fiyat || 0)
    const tier = user ? kademeliIskontoUygula(raw, grupIskontoOrani, ozelIskontoOrani) : null
    const unit = tier?.varMi ? tier.yeniFiyat : raw
    // Kampanya sepette seçilir: karttaki indirimli fiyat bilgidir, sepete `unit` yazılır.
    // Tutar indirimi sepette bir kez düşer, ürün başına gösterilmez.
    if (kampanya?.indirim_tipi === 'yuzde') return { unit, sale: unit * (1 - kampanya.indirim_degeri / 100), old: unit, discount: kampanya.indirim_degeri }
    return tier?.varMi ? { unit, sale: unit, old: tier.eskiFiyat, discount: tier.oran } : { unit, sale: raw, old: raw, discount: 0 }
  }, [stock, kampanya, user, grupIskontoOrani, ozelIskontoOrani])

  async function add() {
    if (!stock || pending.current) return
    pending.current = true
    setAdding(true)
    try {
      await sepeteEkle({
        stok_varyant_id: stock.id,
        urun_id: urun.id,
        urun_adi: urun.urun_adi,
        birim_turu: stock.birim_turu,
        birim_adedi: stock.birim_adedi,
        birim_adedi_turu: stock.birim_adedi_turu || stock.birim_turu,
        birim_fiyat: price.unit,
        miktar: minimum,
        gorsel_url: getImageUrl(image),
        min_siparis_miktari: stock.min_siparis_miktari,
      })
    } finally {
      pending.current = false
      if (mounted.current) setAdding(false)
    }
  }
  const change = (next: number) => { if (stock) void miktarGuncelle(stock.id, next < minimum ? 0 : next) }

  return <article className="product min-w-0" data-product={urun.id}>
    <div className="relative">
      {rank && <span className="rank" aria-label={`${rank}. sırada`}>{rank}</span>}
      <ProductArt eager={eager} product={urun} src={image} sizes={imageSizes} status={status} discount={showPrice ? price.discount : 0} />
    </div>
    <span className="family mt-3">{urun.kategoriler?.kategori_adi || displayName(urun.markalar?.marka_adi || 'Efsane Baharat')}</span>
    <Link to={productPath(urun)}><h3 className="line-clamp-3">{name}</h3></Link>
    <div className="price">
      {!showPrice ? <PriceLocked compact /> : stock
        ? <span className="amount">{price.old > price.sale && <s>{formatPrice(price.old)}</s>}<span>{formatPrice(price.sale)}</span></span>
        : <small>Satışa hazır paket yok</small>}
      {stock && (stocks.length === 1 ? <small>{pack(stock)}</small>
        : <label className="pack"><select aria-label={`${name} paketi`} value={stock.id} disabled={busy} onChange={event => setSelection({ scope, id: event.target.value })}>
          {stocks.map((row: any) => <option key={row.id} value={row.id}>{pack(row)}</option>)}
        </select><ChevronDown size={14} aria-hidden="true" /></label>)}
    </div>
    <div className="purchase">
      {!showPrice ? <Link to={productPath(urun)} className="add">Ürünü incele<ArrowUpRight size={17} aria-hidden="true" /></Link>
        : line ? <div className="counter" role="group" aria-label={`${name} sepetteki miktar`}>
          <IconButton label={`${name} azalt`} disabled={busy} onClick={() => change(line.miktar - 1)}><Minus size={18} aria-hidden="true" /></IconButton>
          <output aria-live="polite">{line.miktar.toLocaleString('tr-TR')} adet</output>
          <IconButton label={`${name} artır`} disabled={busy} onClick={() => change(line.miktar + 1)}><Plus size={18} aria-hidden="true" /></IconButton>
        </div>
        : status.inStock === false || !stock ? <button type="button" className="add" disabled>Stokta yok</button>
        : <button type="button" className="add" aria-label={`${name} sepete ekle`} disabled={busy} aria-busy={busy} onClick={() => { void add().catch(() => { /* SepetContext hata mesajını gösterir. */ }) }}>
          <ShoppingBag size={17} aria-hidden="true" />Sepete ekle
        </button>}
    </div>
  </article>
}
