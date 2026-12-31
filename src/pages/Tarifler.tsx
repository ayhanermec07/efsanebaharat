import { useEffect, useMemo, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Banner, Empty } from '../components/Motif'
import RecipeGrid, { RecipeGridSkeleton } from '../components/RecipeGrid'
import { RECIPE_CATEGORIES, recipeListJsonLd, type RecipeCard } from '../lib/recipe'
import { embeddedData, keepIfSame } from '../lib/embedded-data'
import { loadRecipes } from '../lib/recipes'

export default function Tarifler() {
  const [recipes, setRecipes] = useState<RecipeCard[]>(() => embeddedData<RecipeCard[]>('tarif-listesi') || [])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(() => recipes.length ? 'ready' : 'loading')
  const [attempt, setAttempt] = useState(0)
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    let active = true
    const ready = embeddedData<RecipeCard[]>('tarif-listesi')?.length
    if (!ready) setState('loading')
    loadRecipes().then(rows => { if (active) { setRecipes(current => keepIfSame(current, rows)); setState('ready') } },
      error => { console.error('Tarifler yüklenemedi:', error); if (active && !ready) setState('error') })
    return () => { active = false }
  }, [attempt])

  const shown = useMemo(() => {
    const words = search.toLocaleLowerCase('tr').split(/\s+/).filter(Boolean)
    return recipes.filter(recipe => (!category || recipe.kategori === category)
      && words.every(word => `${recipe.ad} ${recipe.ozet}`.toLocaleLowerCase('tr').includes(word)))
  }, [recipes, category, search])
  const categories = RECIPE_CATEGORIES.filter(name => recipes.some(recipe => recipe.kategori === name))

  return <section className="wrap blockSpace">
    {recipes.length > 0 && <script type="application/ld+json">{JSON.stringify(recipeListJsonLd(recipes, window.location.origin))}</script>}
    <Banner title="Tarif defteri" />
    <p className="lead text-center">Ölçüleri tam, adım adım tarifler. Kullandığınız baharatı tariften sepete ekleyebilirsiniz.</p>
    {state === 'loading' ? <RecipeGridSkeleton count={6} />
      : state === 'error' ? <Empty title="Tarifler yüklenemedi"><p>Bağlantıyı kontrol edip tekrar deneyin.</p><button type="button" className="button" onClick={() => setAttempt(value => value + 1)}><RotateCcw size={18} aria-hidden="true" />Tekrar dene</button></Empty>
      : <>
        <div className="recipeFilters">
          <label htmlFor="tarif-ara" className="sr-only">Tarif ara</label>
          <input id="tarif-ara" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tarif ara" maxLength={80} />
          <div className="filters pills" role="group" aria-label="Tarif türü">
            {['', ...categories].map(name => <button key={name} type="button" className={category === name ? 'on' : ''} aria-pressed={category === name} onClick={() => setCategory(name)}>{name || 'Tümü'}</button>)}
          </div>
        </div>
        {shown.length ? <RecipeGrid recipes={shown} eager /> : <Empty title="Tarif bulunamadı"><p>Başka bir kelime ya da tür deneyin.</p></Empty>}
      </>}
  </section>
}
