import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Clock, Plus, UsersRound } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useSepet } from '../contexts/SepetContext'
import { loadPublicCatalog, type CatalogProduct } from '../lib/catalog'
import { formatPrice } from '../lib/currency'
import { canSeePrices } from '../lib/price-visibility'
import { recipes, type RecipeItem } from '../lib/recipes'
import { publicPages } from '../lib/seo'
import { displayName, productPath } from '../lib/seo-paths.mjs'
import { akilliBirimGoster } from '../utils/birimDonusturucu'
import { getImageUrl } from '../utils/imageUtils'
import { kademeliIskontoUygula } from '../utils/iskonto'
import Bulunamadi from './Bulunamadi'

const same = (a: string, b: string) => a.trim().toLocaleUpperCase('tr') === b.trim().toLocaleUpperCase('tr')

export default function Tarif() {
  const { slug } = useParams()
  const recipe = recipes.find(item => item.slug === slug)
  const wanted = recipe?.items.find(item => item.product)?.product
  const [product, setProduct] = useState<CatalogProduct | null>(null)

  useEffect(() => {
    setProduct(null)
    if (!wanted) return
    const controller = new AbortController()
    loadPublicCatalog({ q: wanted.query, limit: 48 }, controller.signal).then(page => {
      if (controller.signal.aborted) return
      setProduct(wanted.names.map(name => page.urunler.find(item => same(item.urun_adi, name))).find(Boolean) || null)
    }).catch(() => { /* Ürün bulunamazsa tarif ürün bağı olmadan okunur. */ })
    return () => controller.abort()
  }, [wanted])

  if (!recipe) return <Bulunamadi />
  const structured = {
    '@context': 'https://schema.org', '@type': 'Recipe', name: recipe.name, description: publicPages[`/tarif/${recipe.slug}`]?.description,
    image: new URL(recipe.image, window.location.origin).href, totalTime: `PT${recipe.minutes}M`, recipeYield: `${recipe.portions} kişilik`,
    recipeIngredient: recipe.items.map(item => item.text), recipeInstructions: recipe.steps.map(text => ({ '@type': 'HowToStep', text })),
    author: { '@type': 'Organization', name: 'Efsane Baharat' },
  }
  return <section className="wrap pb-14">
    <script type="application/ld+json">{JSON.stringify(structured)}</script>
    <Link to="/tarifler" className="back"><ArrowLeft size={18} aria-hidden="true" />Tarif defteri</Link>
    <div className="split top">
      <img className="dish" src={recipe.image} width="508" height="620" alt={recipe.name} />
      <div className="info">
        <div className="label flex items-center gap-2"><Clock size={16} aria-hidden="true" />{recipe.minutes} dk <UsersRound size={16} aria-hidden="true" />{recipe.portions} kişilik</div>
        <h1>{recipe.name}</h1>
        <h2 className="sub mb-2 mt-6">Malzemeler</h2>
        <ul className="ingredients">{recipe.items.map(item => <Ingredient key={item.text} item={item} product={item.product ? product : null} />)}</ul>
        <h2 className="sub mb-3 mt-6">Hazırlanışı</h2>
        <ol className="steps">{recipe.steps.map((step, index) => <li key={step}><b>{index + 1}</b><span>{step}</span></li>)}</ol>
        {product && <Link className="button mt-6" to={productPath(product)}>{displayName(product.urun_adi)} ürününü gör <ArrowRight size={19} aria-hidden="true" /></Link>}
      </div>
    </div>
  </section>
}

function Ingredient({ item, product }: { item: RecipeItem; product: CatalogProduct | null }) {
  const { sepeteEkle, bekleyenStoklar } = useSepet()
  const { user, isAdmin, musteriData, grupIskontoOrani, ozelIskontoOrani } = useAuth()
  const stock = product?.urun_stoklari.find(row => Number(row.fiyat) > 0)
  const canBuy = stock && canSeePrices({ isAdmin, musteriTipi: musteriData?.musteri_tipi }) && musteriData?.musteri_tipi !== 'xml_musteri'
  const tier = stock && user ? kademeliIskontoUygula(Number(stock.fiyat), grupIskontoOrani, ozelIskontoOrani) : null
  const price = tier?.varMi ? tier.yeniFiyat : Number(stock?.fiyat || 0)
  const pack = stock && akilliBirimGoster(stock.birim_adedi || 1, stock.birim_adedi_turu || stock.birim_turu)
  return <li>
    <Check size={16} aria-hidden="true" /><span>{item.text}</span>
    {product && <Link to={productPath(product)} className="ours">{displayName(product.urun_adi)}</Link>}
    {product && canBuy && <button type="button" className="mini" disabled={bekleyenStoklar.has(stock.id)} aria-label={`${displayName(product.urun_adi)} ${pack} sepete ekle`}
      onClick={() => { void sepeteEkle({
        stok_varyant_id: stock.id, urun_id: product.id, urun_adi: product.urun_adi, birim_turu: stock.birim_turu,
        birim_adedi: stock.birim_adedi ?? undefined, birim_adedi_turu: stock.birim_adedi_turu || stock.birim_turu, birim_fiyat: price,
        miktar: stock.min_siparis_miktari || 1, gorsel_url: getImageUrl(product.urun_gorselleri[0]?.gorsel_url || product.ana_gorsel_url || ''),
        min_siparis_miktari: stock.min_siparis_miktari ?? undefined,
      }) }}><Plus size={15} aria-hidden="true" />{pack} · {formatPrice(price)}</button>}
  </li>
}
