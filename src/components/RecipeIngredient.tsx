import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, Plus } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useSepet } from '../contexts/SepetContext'
import { formatPrice } from '../lib/currency'
import { canSeePrices } from '../lib/price-visibility'
import type { RecipeIngredient as Item } from '../lib/recipe'
import { displayName, productPath } from '../lib/seo-paths.mjs'
import { useStockStatus } from '../lib/stock-status'
import { akilliBirimGoster } from '../utils/birimDonusturucu'
import { getImageUrl } from '../utils/imageUtils'
import { kademeliIskontoUygula } from '../utils/iskonto'

type Option = { key: string; label: string; product: any; stock: any }
const pack = (stock: any) => akilliBirimGoster(stock.birim_adedi || 1, stock.birim_adedi_turu || stock.birim_turu)

// Bir ürünün birden fazla paketi varsa her paket ayrı seçenektir.
function options(products: any[]): Option[] {
  return products.flatMap(product => {
    const stocks = product.urun_stoklari.filter((row: any) => Number(row.fiyat) > 0)
    return stocks.map((stock: any) => ({ key: stock.id, product, stock, label: `${displayName(product.urun_adi)}${stocks.length > 1 ? ` · ${pack(stock)}` : ''}` }))
  })
}

/** Tarif satırı: ölçü, malzeme, etiketli ürün (birden fazlaysa açılır liste) ve sepete ekleme. */
export default function RecipeIngredient({ item, products }: { item: Item; products: any[] }) {
  const [selected, setSelected] = useState('')
  const { sepeteEkle, sepetItems, bekleyenStoklar } = useSepet()
  const { user, isAdmin, musteriData, grupIskontoOrani, ozelIskontoOrani } = useAuth()
  const list = options(products)
  const current = list.find(option => option.key === selected) || list[0]
  const stock = current?.stock
  const status = useStockStatus(stock)
  const canBuy = stock && canSeePrices({ isAdmin, musteriTipi: musteriData?.musteri_tipi }) && musteriData?.musteri_tipi !== 'xml_musteri'
  const tier = stock && user ? kademeliIskontoUygula(Number(stock.fiyat), grupIskontoOrani, ozelIskontoOrani) : null
  const price = tier?.varMi ? tier.yeniFiyat : Number(stock?.fiyat || 0)
  const inCart = stock && sepetItems.find(line => line.stok_varyant_id === stock.id)?.miktar
  const name = current ? displayName(current.product.urun_adi) : ''

  return <li>
    <Check size={16} aria-hidden="true" /><span className="what"><b>{item.olcu}</b> {item.ad}</span>
    {current && (list.length > 1
      ? <span className="pick"><select className="ours" value={current.key} onChange={event => setSelected(event.target.value)} aria-label={`${item.ad} için ürün seçin`}>
        {list.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
      </select><ChevronDown size={14} aria-hidden="true" /></span>
      : <Link to={productPath(current.product)} className="ours">{name}</Link>)}
    {current && canBuy && (status.inStock === false ? <span className="soldOut">Stokta yok</span>
      : <button type="button" className="mini" disabled={bekleyenStoklar.has(stock.id)} aria-label={`${name} ${pack(stock)} sepete ekle`}
        onClick={() => { void sepeteEkle({
          stok_varyant_id: stock.id, urun_id: current.product.id, urun_adi: current.product.urun_adi, birim_turu: stock.birim_turu,
          birim_adedi: stock.birim_adedi ?? undefined, birim_adedi_turu: stock.birim_adedi_turu || stock.birim_turu, birim_fiyat: price,
          miktar: stock.min_siparis_miktari || 1, gorsel_url: getImageUrl(current.product.urun_gorselleri[0]?.gorsel_url || current.product.ana_gorsel_url || ''),
          min_siparis_miktari: stock.min_siparis_miktari ?? undefined,
        }) }}>{inCart ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}{pack(stock)} · {formatPrice(price)}{inCart ? ` (${inCart})` : ''}</button>)}
  </li>
}
