import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, Lightbulb, RotateCcw, UsersRound } from 'lucide-react'
import { Empty } from '../components/Motif'
import RecipeIngredient from '../components/RecipeIngredient'
import { SiteImage } from '../components/SiteImage'
import { useAuth } from '../contexts/AuthContext'
import { durationText, recipeDescription, recipeJsonLd, recipeTitle, type Recipe } from '../lib/recipe'
import { loadRecipe } from '../lib/recipes'
import { applyRecipeSeo } from '../lib/recipe-seo'
import { loadProductsByIds } from '../lib/storefront-products'
import Bulunamadi from './Bulunamadi'

export default function Tarif() {
  const { slug = '' } = useParams()
  const { user, musteriData } = useAuth()
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [products, setProducts] = useState<Map<string, any>>(new Map())
  const customerType = musteriData?.musteri_tipi

  useEffect(() => {
    let active = true
    setState('loading')
    setRecipe(null)
    loadRecipe(slug).then(row => { if (active) { setRecipe(row); setState(row ? 'ready' : 'missing') } },
      error => { console.error('Tarif yüklenemedi:', error); if (active) setState('error') })
    return () => { active = false }
  }, [slug, attempt])

  useEffect(() => {
    if (!recipe) return
    return applyRecipeSeo(recipeTitle(recipe), recipeDescription(recipe), recipe.gorsel_url)
  }, [recipe])

  useEffect(() => {
    let active = true
    setProducts(new Map())
    const ids = [...new Set((recipe?.malzemeler || []).flatMap(item => item.urunler))]
    // Ürünler yüklenemezse tarif ürün bağı olmadan okunur.
    loadProductsByIds(ids, customerType).then(rows => { if (active) setProducts(new Map(rows.map(row => [row.id, row]))) },
      error => { console.error('Tarif ürünleri yüklenemedi:', error) })
    return () => { active = false }
  }, [recipe, customerType, user?.id])

  if (state === 'missing') return <Bulunamadi />
  if (state === 'error') return <section className="wrap blockSpace"><Empty page title="Tarif yüklenemedi"><p>Bağlantıyı kontrol edip tekrar deneyin.</p><button type="button" className="button" onClick={() => setAttempt(value => value + 1)}><RotateCcw size={18} aria-hidden="true" />Tekrar dene</button></Empty></section>
  if (!recipe) return <section className="wrap pb-14" role="status" aria-label="Tarif yükleniyor"><div className="split top mt-14 animate-pulse"><div className="dish bg-[#eadfcd]" /><div className="h-64 rounded-xl bg-[#f3e9d6]" /></div></section>

  return <section className="wrap pb-14">
    {recipeJsonLd(recipe, window.location.origin).map(data => <script key={data['@type']} type="application/ld+json">{JSON.stringify(data)}</script>)}
    <Link to="/tarifler" className="back"><ArrowLeft size={18} aria-hidden="true" />Tarif defteri</Link>
    <div className="split top">
      <figure className="dishPhoto min-w-0">
        <SiteImage variant="detail" loading="eager" className="dish" src={recipe.gorsel_url || ''} width="508" height="620" sizes="(min-width: 1024px) 45vw, 90vw" alt={recipe.ad} />
        {recipe.gorsel_atif && <figcaption>Fotoğraf: {recipe.gorsel_atif_url ? <a href={recipe.gorsel_atif_url} target="_blank" rel="noopener noreferrer nofollow">{recipe.gorsel_atif}</a> : recipe.gorsel_atif}</figcaption>}
      </figure>
      <div className="info">
        <div className="label flex flex-wrap items-center gap-2"><Clock size={16} aria-hidden="true" />{durationText(recipe.sure_dakika)} <UsersRound size={16} aria-hidden="true" />{recipe.porsiyon} kişilik</div>
        <h1>{recipe.ad}</h1>
        <p>{recipe.ozet}</p>
        <h2 className="sub mb-2 mt-6">Malzemeler</h2>
        <p className="measure">1 su bardağı = 200 ml · 1 yemek kaşığı = 15 ml · 1 tatlı kaşığı = 10 ml · 1 çay kaşığı = 5 ml</p>
        <ul className="ingredients">{recipe.malzemeler.map((item, index) => <RecipeIngredient key={`${index}-${item.ad}`} item={item} products={item.urunler.map(id => products.get(id)).filter(Boolean)} />)}</ul>
        <h2 className="sub mb-3 mt-6">Hazırlanışı</h2>
        <ol className="steps">{recipe.adimlar.map((step, index) => <li key={step} id={`adim-${index + 1}`}><b>{index + 1}</b><span>{step}</span></li>)}</ol>
        {recipe.puf_noktasi && <div className="recipeTip"><Lightbulb size={20} aria-hidden="true" /><p><strong>Püf noktası:</strong> {recipe.puf_noktasi}</p></div>}
        {recipe.sorular.length > 0 && <><h2 className="sub mt-6">Sık sorulan sorular</h2>
          <dl className="recipeFaq">{recipe.sorular.map(item => <div key={item.soru}><dt>{item.soru}</dt><dd>{item.cevap}</dd></div>)}</dl></>}
      </div>
    </div>
  </section>
}
