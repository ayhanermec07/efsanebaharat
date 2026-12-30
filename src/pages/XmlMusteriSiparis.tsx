import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ArrowRight, FileText, Plus, Search, Trash2 } from 'lucide-react'
import AccountShell, { AccountLoading } from '../components/AccountShell'
import IconButton from '../components/IconButton'
import Quantity from '../components/Quantity'
import { formatPrice } from '../lib/currency'
import { displayName } from '../lib/seo-paths.mjs'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { attachViewerPrices, STOREFRONT_STOCK_COLUMNS } from '../lib/stock-prices'
import XmlOrderFields from '../components/XmlOrderFields'
import { useBakiye } from '../lib/bakiye'
import { emptyXmlOrderFields, preferXmlStocks, sendXmlOrder, useXmlOrderOptions, xmlOrderFieldsError } from '../lib/xml-order'

interface Stock { id: string; urun_id: string; birim_turu: string; birim_adedi?: number; birim_adedi_turu?: string; fiyat: number; stok_grubu?: string }
interface Product { id: string; urun_adi: string; urun_kodu?: string; stoklar: Stock[] }
interface OrderItem { urun_id: string; urun_adi: string; birim_turu: string; birim_adedi?: number; birim_adedi_turu?: string; miktar: number; birim_fiyat: number }

const stockKey = (stock: Pick<Stock, 'birim_turu' | 'birim_adedi' | 'birim_adedi_turu'>) => `${stock.birim_turu}|${stock.birim_adedi || 100}|${stock.birim_adedi_turu || stock.birim_turu}`
const itemKey = (item: Pick<OrderItem, 'urun_id' | 'birim_turu' | 'birim_adedi' | 'birim_adedi_turu'>) => `${item.urun_id}|${stockKey(item)}`

export default function XmlMusteriSiparis() {
  const navigate = useNavigate()
  const { user, musteriData, loading: authLoading } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [items, setItems] = useState<OrderItem[]>([])
  const [productQuery, setProductQuery] = useState('')
  const [selectedProductId, setSelectedProductId] = useState('')
  const [selectedStockKey, setSelectedStockKey] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [fields, setFields] = useState(emptyXmlOrderFields)
  const { options, error: optionsError } = useXmlOrderOptions(Boolean(user && musteriData?.musteri_tipi === 'xml_musteri'))
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!authLoading && (!user || musteriData?.musteri_tipi !== 'xml_musteri')) { navigate('/giris'); return }
    if (user && musteriData?.musteri_tipi === 'xml_musteri') void loadProducts()
  }, [authLoading, musteriData?.musteri_tipi, navigate, user])

  async function loadProducts() {
    try {
      setLoading(true)
      // Fiyat izleyiciye göre sunucuda gelir: XML müşterisi toptan fiyatı görür.
      const [{ data: productRows, error: productError }, { data: stockRows, error: stockError }, { data: priceRows, error: priceError }] = await Promise.all([
        supabase.from('urunler').select('id, urun_adi, urun_kodu').eq('aktif_durum', true).eq('aktif', true).order('urun_adi'),
        supabase.from('urun_stoklari').select(STOREFRONT_STOCK_COLUMNS).eq('aktif_durum', true).eq('aktif', true),
        supabase.rpc('viewer_stock_prices', { p_urun_ids: null }),
      ])
      if (productError || stockError || priceError) throw productError || stockError || priceError
      const stocks = attachViewerPrices(stockRows || [], priceRows || []).filter((stock) => !stock.stok_grubu || stock.stok_grubu === 'hepsi' || stock.stok_grubu === 'xml_musteri') as Stock[]
      const byProduct = (productId: string) => preferXmlStocks(stocks.filter((stock) => stock.urun_id === productId))
      setProducts((productRows || []).map((product) => ({ ...product, stoklar: byProduct(product.id) })).filter((product) => product.stoklar.length > 0))
    } catch (error: any) { console.error(error); toast.error(error.message || 'Ürünler yüklenemedi') } finally { setLoading(false) }
  }

  const matchingProducts = useMemo(() => {
    const query = productQuery.trim().toLocaleLowerCase('tr-TR')
    return query ? products.filter((product) => `${product.urun_adi} ${product.urun_kodu || ''}`.toLocaleLowerCase('tr-TR').includes(query)).slice(0, 8) : []
  }, [productQuery, products])
  const selectedProduct = useMemo(() => products.find((product) => product.id === selectedProductId) || null, [products, selectedProductId])
  const selectedStock = useMemo(() => selectedProduct?.stoklar.find((stock) => stockKey(stock) === selectedStockKey) || null, [selectedProduct, selectedStockKey])
  const total = useMemo(() => items.reduce((sum, item) => sum + item.miktar * item.birim_fiyat, 0), [items])

  function selectProduct(product: Product) { setSelectedProductId(product.id); setSelectedStockKey(stockKey(product.stoklar[0])); setProductQuery(product.urun_adi) }
  function addItem() {
    if (!selectedProduct || !selectedStock) return toast.error('Önce bir ürün ve birim seçin')
    const next: OrderItem = { urun_id: selectedProduct.id, urun_adi: selectedProduct.urun_adi, birim_turu: selectedStock.birim_turu, birim_adedi: selectedStock.birim_adedi, birim_adedi_turu: selectedStock.birim_adedi_turu || selectedStock.birim_turu, miktar: Math.max(1, Math.floor(Number(quantity) || 1)), birim_fiyat: Number(selectedStock.fiyat || 0) }
    if (next.birim_fiyat <= 0) return toast.error('Bu ürün için geçerli fiyat bulunamadı')
    setItems((current) => { const index = current.findIndex((item) => itemKey(item) === itemKey(next)); return index < 0 ? [...current, next] : current.map((item, itemIndex) => itemIndex === index ? { ...item, miktar: item.miktar + next.miktar } : item) })
    setQuantity(1); setProductQuery(''); setSelectedProductId(''); setSelectedStockKey(''); toast.success('Ürün sipariş listesine eklendi')
  }
  function changeQuantity(index: number, value: number) { setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, miktar: Math.max(1, Math.floor(value) || 1) } : item)) }
  const unitCount = items.reduce((sum, item) => sum + item.miktar, 0)
  const packagingFee = fields.packaging && options ? options.packaging_fee * unitCount : 0
  const dropshippingFee = items.length && options ? Number(options.dropshipping_fee || 0) : 0
  const bakiye = useBakiye()
  const tahminiToplam = total + packagingFee + dropshippingFee
  // Yalnız yol gösterir; bakiye sipariş anında sunucuda denetlenir.
  const eksikBakiye = fields.payment === 'bakiye' ? Math.max(0, Math.round((tahminiToplam - bakiye.toplam) * 100) / 100) : 0
  const fieldsError = xmlOrderFieldsError(fields, options)
  async function createOrder() {
    if (!user) return toast.error('Önce giriş yapmanız gerekiyor')
    if (!items.length) return toast.error('En az bir ürün ekleyin')
    if (fieldsError) return toast.error(fieldsError)
    setSubmitting(true)
    try {
      const siparisNo = await sendXmlOrder(items.map(({ urun_id, birim_turu, birim_adedi, birim_adedi_turu, miktar }) => ({ urun_id, birim_turu, birim_adedi, birim_adedi_turu, miktar })), fields, options)
      toast.success(`${siparisNo} numaralı siparişiniz gönderildi`); navigate('/xml-siparislerim')
    } catch (error: any) { console.error(error); toast.error(error.message || 'Sipariş gönderilemedi'); void bakiye.yenile() } finally { setSubmitting(false) }
  }
  if (authLoading || loading) return <AccountLoading />

  const unit = (row: Pick<Stock, 'birim_turu' | 'birim_adedi' | 'birim_adedi_turu'>) => row.birim_adedi ? `${row.birim_adedi} ${row.birim_adedi_turu || row.birim_turu}` : row.birim_turu

  return <AccountShell title="Sipariş oluştur" lead="Ürünleri ekleyin; platform, kargo ve barkod bilgilerini seçip siparişi gönderin." action={<Link to="/xml-siparislerim" className="button ghost"><FileText size={18} aria-hidden="true" />Sipariş geçmişim</Link>}>
    <div className="xmlGrid">
      <div className="panel">
        <div className="order"><h2 className="sub">Ürün ekle</h2>
          <div className="inlineSearch"><Search size={19} aria-hidden="true" /><input type="search" value={productQuery} onChange={event => { setProductQuery(event.target.value); setSelectedProductId(''); setSelectedStockKey('') }} placeholder="Ürün adı veya kodu" aria-label="Ürün ara" /></div>
          {productQuery.trim() && !selectedProduct && (matchingProducts.length ? matchingProducts.map(product => <button key={product.id} type="button" onClick={() => selectProduct(product)} className="hit"><span>{displayName(product.urun_adi)}<small>{[product.urun_kodu, `${unit(product.stoklar[0])} · ${formatPrice(Number(product.stoklar[0].fiyat))}`].filter(Boolean).join(' · ')}</small></span><Plus size={18} aria-hidden="true" /></button>) : <p>Ürün bulunamadı.</p>)}
          {selectedProduct && <div className="form pickRow">
            <label>Birim<select value={selectedStockKey} onChange={event => setSelectedStockKey(event.target.value)}>{selectedProduct.stoklar.map(stock => <option key={stock.id} value={stockKey(stock)}>{unit(stock)}</option>)}</select></label>
            <div className="field"><span>Miktar</span><Quantity value={quantity} onChange={value => setQuantity(Math.max(1, Math.floor(value)))} /></div>
            <button type="button" onClick={addItem} className="button"><Plus size={18} aria-hidden="true" />Ekle</button>
          </div>}
          {selectedStock && <p>Görünen birim fiyat: <strong>{formatPrice(Number(selectedStock.fiyat))}</strong>. Gönderimde güncel fiyat ve stok tekrar kontrol edilir.</p>}
        </div>
        <div className="order"><h2 className="sub">Sipariş listesi</h2>
          {items.length === 0 ? <p>Henüz ürün eklenmedi.</p> : items.map((item, index) => <div className="xmlLine noArt" key={itemKey(item)}>
            <span className="min-w-0 break-words"><b>{displayName(item.urun_adi)}</b><small>{unit(item)} · {formatPrice(item.birim_fiyat)}</small></span>
            <IconButton label={`${displayName(item.urun_adi)} kaldır`} onClick={() => setItems(current => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={18} aria-hidden="true" /></IconButton>
            <Quantity value={item.miktar} label={`${displayName(item.urun_adi)} miktarı`} onChange={value => changeQuantity(index, value)} />
            <strong>{formatPrice(item.miktar * item.birim_fiyat)}</strong>
          </div>)}
        </div>
      </div>
      <aside className="summary sand"><h2 className="mb-4">Gönderim bilgileri</h2>
        {options ? <XmlOrderFields options={options} value={fields} onChange={setFields} unitCount={unitCount} bakiye={bakiye.hedef ? bakiye.toplam : null} eksikBakiye={eksikBakiye} onError={message => toast.error(message)} /> : <p className="hint">{optionsError || 'Sipariş seçenekleri yükleniyor…'}</p>}
        <dl>
          {packagingFee > 0 && <div><dt>Ambalaj</dt><dd>+{formatPrice(packagingFee)}</dd></div>}
          {dropshippingFee > 0 && <div><dt>Dropshipping bedeli</dt><dd>+{formatPrice(dropshippingFee)}</dd></div>}
          <div className="total"><dt>Tahmini toplam</dt><dd>{formatPrice(tahminiToplam)}</dd></div>
        </dl>
        <p className="hint">Kesin tutar, gönderim sırasında geçerli fiyatlar üzerinden hesaplanır.</p>
        {items.length > 0 && fieldsError && <p className="error" role="status">{fieldsError}</p>}
        <button type="button" disabled={submitting || !items.length || Boolean(fieldsError) || eksikBakiye > 0} aria-busy={submitting} onClick={createOrder} className="button mt-4 w-full">{submitting ? 'Gönderiliyor…' : 'Siparişi gönder'}<ArrowRight size={19} aria-hidden="true" /></button>
      </aside>
    </div>
  </AccountShell>
}
