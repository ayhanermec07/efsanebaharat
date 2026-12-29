import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import './index.css'
import './styles/magaza.css'
import App from './App.tsx'

// Ön-üretilmiş (botlar için) başlık etiketleri uygulama açılınca kaldırılır; sayfa bilgisi
// bundan sonra uygulamanın SEO bileşenlerinden gelir ve gezinmede eski veri kalmaz.
document.querySelectorAll('head [data-prerender]').forEach(element => element.remove())

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
)
