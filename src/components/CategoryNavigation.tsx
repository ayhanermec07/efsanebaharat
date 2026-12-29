import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { Link } from 'react-router-dom'
import { flattenCategoryTree, type CategoryNode } from '../lib/category-hierarchy'
import { categoryPathMap } from '../lib/seo-paths.mjs'

// Menü penceresindeki kategori ağacı: alt kategorisi olan satır dokununca açılır.
export default function CategoryNavigation({ nodes, onNavigate, paths }: { nodes: CategoryNode[]; onNavigate: () => void; paths?: Map<string, string> }) {
  const links = paths ?? categoryPathMap(flattenCategoryTree(nodes))
  const href = (id: string) => links.get(id) ?? `/urunler?kategori=${id}`
  return <ul className="min-w-0">
    {nodes.map(({ category, children }) => <li key={category.id} className="min-w-0">
      {children.length ? <details className="catBranch">
        <summary className="row"><span className="min-w-0 break-words">{category.kategori_adi}</span><ChevronDown aria-hidden="true" /></summary>
        <div className="catChildren">
          <Link to={href(category.id)} onClick={onNavigate} className="row">Tüm {category.kategori_adi} ürünleri<ArrowUpRight aria-hidden="true" /></Link>
          <CategoryNavigation nodes={children} onNavigate={onNavigate} paths={links} />
        </div>
      </details> : <Link to={href(category.id)} onClick={onNavigate} className="row"><span className="min-w-0 break-words">{category.kategori_adi}</span><ArrowUpRight aria-hidden="true" /></Link>}
    </li>)}
  </ul>
}
