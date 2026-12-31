import type { ComponentProps } from 'react'
import UrunKart from './UrunKart'

export const SHELF_GRID = 'shelf grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4'

export default function Shelf({ products, ranked = false, eager = false, kampanya }: { products: any[]; ranked?: boolean; eager?: boolean; kampanya?: ComponentProps<typeof UrunKart>['kampanya'] }) {
  return <div className={SHELF_GRID}>{products.map((urun, index) => <UrunKart key={urun.id} urun={urun} kampanya={kampanya} eager={eager && index < 2} rank={ranked ? index + 1 : undefined} />)}</div>
}

export function ShelfSkeleton({ count = 8 }: { count?: number }) {
  return <div className={SHELF_GRID} role="status" aria-label="Ürünler yükleniyor">
    {Array.from({ length: count }, (_, item) => <div key={item} className="cardSkeleton" aria-hidden="true"><i /><b /><b /></div>)}
  </div>
}
