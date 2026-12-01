type ProductLike = { id: string; urun_adi?: string | null; name?: string | null }
type CategoryLike = { id: string; kategori_adi: string; ust_kategori_id?: string | null }

export function slugify(text: unknown, max?: number): string
export function productPath(product: ProductLike): string
export function productIdFromParam(param: unknown): string | null
export function categoryPathMap(categories: CategoryLike[] | null | undefined): Map<string, string>
export function categoryIdFromSlug(categories: CategoryLike[] | null | undefined, slug: unknown): string | null
export function displayName(name: unknown): string
