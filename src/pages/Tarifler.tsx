import { Banner } from '../components/Motif'
import RecipeGrid from '../components/RecipeGrid'

export default function Tarifler() {
  return <section className="wrap blockSpace">
    <Banner title="Tarif defteri" />
    <p className="lead text-center">Baharatlarımızla mutfağınızda deneyebileceğiniz tarifler.</p>
    <RecipeGrid />
  </section>
}
