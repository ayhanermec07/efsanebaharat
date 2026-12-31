import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, UsersRound } from 'lucide-react'
import { durationText, type RecipeCard } from '../lib/recipe'
import { SiteImage } from './SiteImage'

export default function RecipeGrid({ recipes, eager = false }: { recipes: RecipeCard[]; eager?: boolean }) {
  return <div className="recipeGrid">{recipes.map((recipe, index) => <Link key={recipe.slug} to={`/tarif/${recipe.slug}`} className="recipe min-w-0">
    <SiteImage src={recipe.gorsel_url || ''} width="508" height="552" sizes="(min-width: 640px) 31vw, 90vw" {...(eager && index === 0 && { loading: 'eager', fetchpriority: 'high' })} alt={recipe.ad} />
    <div className="mt-4 flex items-center justify-between gap-1"><h3 className="min-w-0">{recipe.ad}</h3><ArrowUpRight className="shrink-0" aria-hidden="true" /></div>
    <div className="mt-2 flex items-center gap-2 text-sm"><Clock size={15} aria-hidden="true" />{durationText(recipe.sure_dakika)} <UsersRound size={15} aria-hidden="true" />{recipe.porsiyon} kişilik</div>
  </Link>)}</div>
}

export function RecipeGridSkeleton({ count = 3 }: { count?: number }) {
  return <div className="recipeGrid" role="status" aria-label="Tarifler yükleniyor">{Array.from({ length: count }, (_, i) => <div key={i} className="recipe animate-pulse"><div className="recipePhoto" /><div className="mt-4 h-6 w-2/3 rounded bg-[#eadfcd]" /></div>)}</div>
}
