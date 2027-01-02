import { useCallback, useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { ProductSearch } from '../../components/admin/ProductSearch'
import { SiteImage } from '../../components/SiteImage'
import { loadAdminProducts, type AdminProduct } from '../../lib/admin-product-list'
import { displayName } from '../../lib/seo-paths.mjs'
import { HOME_SHELF } from '../../lib/storefront-products'
import { supabase } from '../../lib/supabase'

const LIMIT = 24
const box = 'min-w-0 rounded-lg bg-white p-4 shadow-sm sm:p-5'
const small = 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white disabled:opacity-40'

export default function OnerilenUrunler() {
  const [ids, setIds] = useState<string[]>([])
  const [products, setProducts] = useState<AdminProduct[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [{ data, error }, list] = await Promise.all([
        supabase.from('onerilen_urunler').select('urun_id').eq('manuel_secim', true).order('goruntuleme_sirasi').order('id'), loadAdminProducts(),
      ])
      if (error) throw error
      setIds([...new Set((data || []).map(row => row.urun_id as string))])
      setProducts(list)
      setState('ready')
    } catch (error) {
      console.error('Önerilen ürünler yüklenemedi:', error)
      setState('error')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  async function save(next: string[], message: string) {
    setBusy(true)
    const { error } = await supabase.rpc('onerilen_urunleri_kaydet', { p_urun_ids: next })
    setBusy(false)
    if (error) { console.error('Önerilen ürünler kaydedilemedi:', error); toast.error('Kaydedilemedi. Bağlantıyı ve oturumunuzu kontrol edin.'); return }
    setIds(next)
    toast.success(message)
  }
  const move = (index: number, by: number) => {
    const next = [...ids]
    const [id] = next.splice(index, 1)
    next.splice(index + by, 0, id)
    void save(next, 'Sıra değişti.')
  }
  const add = (product: AdminProduct) => {
    if (busy) return
    if (ids.includes(product.id)) { toast('Bu ürün zaten listede.'); return }
    if (!product.aktif_durum) { toast.error('Satışta olmayan ürün önerilemez.'); return }
    void save([...ids, product.id], 'Ürün eklendi.')
  }
  const byId = new Map(products.map(product => [product.id, product]))
  const shown = ids.filter(id => byId.get(id)?.aktif_durum).slice(0, HOME_SHELF)

  return <div className="min-w-0">
    <h1>Önerilen Ürünler</h1>
    <p className="mb-5 mt-2 max-w-3xl text-sm leading-6 text-gray-600">Satıştaki ilk {HOME_SHELF} ürün ana sayfadaki “Öne çıkanlar” rafında, bu sırayla görünür. Liste {HOME_SHELF} üründen azsa rafı en yeni ürünler tamamlar. Seçtikleriniz, satış verisi azken “Çok satanlar” rafındaki boşlukları da doldurur.</p>
    {state === 'loading' ? <div role="status" className={box}>Önerilen ürünler yükleniyor…</div>
      : state === 'error' ? <div role="alert" className={`${box} text-red-700`}>Önerilen ürünler yüklenemedi. <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => { setState('loading'); void load() }}>Tekrar dene</button></div>
      : <div className="grid min-w-0 gap-4">
        {ids.length < LIMIT ? <section className={box} aria-label="Ürün ekle"><ProductSearch products={products} onPick={add} /></section> : <p className={`${box} text-sm text-gray-600`}>En fazla {LIMIT} ürün seçilebilir.</p>}
        {!ids.length ? <p className={`${box} text-sm text-gray-600`}>Henüz ürün seçilmedi. “Öne çıkanlar” rafında en yeni ürünler görünüyor.</p>
          : <ol className="grid gap-2">{ids.map((id, index) => {
            const product = byId.get(id), name = product ? displayName(product.urun_adi) : 'Silinmiş ürün'
            const badge = !product?.aktif_durum ? ['bg-amber-100 text-amber-900', 'Satışta değil, görünmüyor'] : shown.includes(id) ? ['bg-green-100 text-green-800', 'Ana sayfada'] : ['bg-gray-100 text-gray-700', 'Yedekte']
            return <li key={id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg bg-white p-3 shadow-sm">
              <SiteImage variant="thumb" src={product?.gorsel || ''} alt="" sizes="56px" className="h-14 w-14 shrink-0 rounded object-contain" />
              <div className="min-w-0 flex-1 basis-40"><p className="break-words font-semibold">{index + 1}. {name}</p>{product?.marka && <p className="break-words text-xs text-gray-600">{displayName(product.marka)}</p>}</div>
              <span className={`rounded-full px-2 py-1 text-xs ${badge[0]}`}>{badge[1]}</span>
              <div className="flex gap-1">
                <button type="button" className={small} disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`${name} yukarı taşı`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                <button type="button" className={small} disabled={busy || index === ids.length - 1} onClick={() => move(index, 1)} aria-label={`${name} aşağı taşı`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                <button type="button" className={`${small} text-red-700`} disabled={busy} onClick={() => void save(ids.filter(row => row !== id), 'Ürün listeden çıkarıldı.')} aria-label={`${name} listeden çıkar`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </li>
          })}</ol>}
      </div>}
  </div>
}
