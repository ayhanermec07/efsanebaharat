import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, UsersRound } from 'lucide-react'
import { recipes } from '../lib/recipes'

export default function RecipeGrid() {
  return <div className="grid gap-6 sm:grid-cols-3">{recipes.map(recipe => <Link key={recipe.slug} to={`/tarif/${recipe.slug}`} className="recipe">
    <img src={recipe.image} width="508" height="552" loading="lazy" decoding="async" alt={recipe.name} />
    <div className="mt-4 flex items-center justify-between gap-1"><h3>{recipe.name}</h3><ArrowUpRight aria-hidden="true" /></div>
    <div className="mt-2 flex items-center gap-2 text-sm"><Clock size={15} aria-hidden="true" />{recipe.minutes} dk <UsersRound size={15} aria-hidden="true" />{recipe.portions} kişilik</div>
  </Link>)}</div>
}
