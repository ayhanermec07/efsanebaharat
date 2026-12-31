import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Edit, ExternalLink, Plus, Save, Star, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { ImageUpload } from '../../components/ImageUpload'
import { SiteImage } from '../../components/SiteImage'
import { emptyRecipe, recipePayload, recipeProblems, type RecipeForm } from '../../lib/admin-recipe'
import { durationText, RECIPE_CATEGORIES, type Recipe, type RecipeIngredient } from '../../lib/recipe'
import { displayName, slugify } from '../../lib/seo-paths.mjs'
import { supabase } from '../../lib/supabase'

type Product = { id: string; urun_adi: string; aktif_durum: boolean; marka: string }
const field = 'min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'
const small = 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white disabled:opacity-40'
const box = 'min-w-0 rounded-lg bg-white p-4 shadow-sm sm:p-5'
const lower = (text: string) => text.toLocaleLowerCase('tr')

// Bütün ürünler bir kez okunur; Türkçe büyük/küçük harf araması tarayıcıda yapılır.
async function loadProducts(): Promise<Product[]> {
  const rows: any[] = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await supabase.from('urunler').select('id, urun_adi, aktif_durum, markalar(marka_adi)').order('urun_adi').order('id').range(from, from + 499)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < 500) break
  }
  return rows.map(row => ({ id: row.id, urun_adi: row.urun_adi, aktif_durum: row.aktif_durum, marka: row.markalar?.marka_adi || '' }))
}

export default function Tarifler() {
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [form, setForm] = useState<RecipeForm | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const load = useCallback(async () => {
    try {
      const [{ data, error }, list] = await Promise.all([supabase.from('tarifler').select('*').order('sira').order('ad'), loadProducts()])
      if (error) throw error
      setRecipes((data || []) as Recipe[])
      setProducts(list)
      setState('ready')
    } catch (error) {
      console.error('Tarifler yüklenemedi:', error)
      setState('error')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const shown = useMemo(() => recipes.filter(recipe => (!status || recipe.durum === status) && lower(recipe.ad).includes(lower(search.trim()))), [recipes, search, status])

  async function remove(recipe: Recipe) {
    if (!confirm(`"${recipe.ad}" tarifi kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`)) return
    const { error } = await supabase.from('tarifler').delete().eq('id', recipe.id)
    if (error) return void toast.error('Tarif silinemedi.')
    toast.success('Tarif silindi.')
    void load()
  }

  if (form) return <RecipeEditor key={form.id || 'yeni'} initial={form} products={products} onClose={() => { setForm(null); window.scrollTo(0, 0) }} onSaved={() => { setForm(null); window.scrollTo(0, 0); void load() }} />
  return <div className="min-w-0">
    <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <h1>Tarifler</h1>
      <button type="button" onClick={() => setForm(emptyRecipe())} disabled={state !== 'ready'} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-white disabled:opacity-50"><Plus className="h-5 w-5" aria-hidden="true" />Yeni tarif</button>
    </div>
    <div className="mb-4 flex flex-col gap-2 sm:flex-row">
      <input aria-label="Tarif ara" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tarif ara" className={`${field} sm:flex-1`} />
      <select aria-label="Durum" value={status} onChange={event => setStatus(event.target.value)} className={`${field} sm:w-48`}><option value="">Bütün durumlar</option><option value="yayinda">Yayında</option><option value="taslak">Taslak</option></select>
    </div>
    {state === 'loading' ? <div role="status" className={box}>Tarifler yükleniyor…</div>
      : state === 'error' ? <div role="alert" className={`${box} text-red-700`}>Tarifler yüklenemedi. <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => { setState('loading'); void load() }}>Tekrar dene</button></div>
      : <>
        <p className="mb-3 text-sm text-gray-600">{shown.length} tarif · {recipes.filter(recipe => recipe.durum === 'yayinda').length} yayında</p>
        <ul className="grid gap-2">{shown.map(recipe => <li key={recipe.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg bg-white p-3 shadow-sm">
          <SiteImage variant="thumb" src={recipe.gorsel_url || ''} alt="" sizes="56px" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 flex-1 basis-40"><p className="break-words font-semibold">{recipe.ad}</p>
            <p className="text-xs text-gray-600">{recipe.kategori} · {durationText(recipe.sure_dakika)} · {new Set(recipe.malzemeler.flatMap(item => item.urunler)).size} etiketli ürün</p></div>
          <span className={`rounded-full px-2 py-1 text-xs ${recipe.durum === 'yayinda' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-900'}`}>{recipe.durum === 'yayinda' ? 'Yayında' : 'Taslak'}</span>
          <div className="flex gap-1">
            {recipe.durum === 'yayinda' && <a href={`/tarif/${recipe.slug}`} target="_blank" rel="noopener noreferrer" className={small} aria-label={`${recipe.ad} sayfasını aç`}><ExternalLink className="h-4 w-4" aria-hidden="true" /></a>}
            <button type="button" onClick={() => { const { created_at: _created, ...rest } = recipe; setForm(rest); window.scrollTo(0, 0) }} className={`${small} gap-1 px-3 text-sm`} aria-label={`${recipe.ad} düzenle`}><Edit className="h-4 w-4" aria-hidden="true" />Düzenle</button>
            <button type="button" onClick={() => { void remove(recipe) }} className={`${small} text-red-700`} aria-label={`${recipe.ad} sil`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </li>)}</ul>
        {!shown.length && <div className={box}>Eşleşen tarif yok.</div>}
      </>}
  </div>
}

function RecipeEditor({ initial, products, onClose, onSaved }: { initial: RecipeForm; products: Product[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(initial)
  const [steps, setSteps] = useState(initial.adimlar.join('\n'))
  const [problems, setProblems] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const images = useMemo(() => form.gorsel_url ? [form.gorsel_url] : [], [form.gorsel_url])
  const dirty = JSON.stringify(form) !== JSON.stringify(initial) || steps !== initial.adimlar.join('\n')
  const set = <K extends keyof RecipeForm>(key: K, value: RecipeForm[K]) => setForm(current => ({ ...current, [key]: value }))
  const setItem = (index: number, change: Partial<RecipeIngredient>) => setForm(current => ({ ...current, malzemeler: current.malzemeler.map((item, i) => i === index ? { ...item, ...change } : item) }))
  const move = (index: number, by: number) => setForm(current => {
    const rows = [...current.malzemeler]
    const [row] = rows.splice(index, 1)
    rows.splice(index + by, 0, row)
    return { ...current, malzemeler: rows }
  })

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const payload = recipePayload({ ...form, adimlar: steps.split('\n') })
    const found = recipeProblems(payload)
    setProblems(found)
    if (found.length) { window.scrollTo(0, 0); return }
    setSaving(true)
    const query = form.id ? supabase.from('tarifler').update(payload).eq('id', form.id) : supabase.from('tarifler').insert(payload)
    const { data, error } = await query.select('id')
    setSaving(false)
    if (error || !data?.length) {
      console.error('Tarif kaydedilemedi:', error)
      setProblems([error?.code === '23505' ? 'Bu sayfa adresi başka bir tarifte kullanılıyor. Adresi değiştirin.'
        : error?.code === '23514' ? 'Bazı alanlar çok uzun ya da eksik. Metinleri kısaltıp tekrar deneyin.' : 'Tarif kaydedilemedi. Bağlantıyı ve oturumunuzu kontrol edin.'])
      window.scrollTo(0, 0)
      return
    }
    toast.success(payload.durum === 'yayinda' ? 'Tarif yayında.' : 'Taslak kaydedildi.')
    onSaved()
  }

  return <form onSubmit={event => { void save(event) }} className="grid min-w-0 gap-4">
    <div>
      <button type="button" onClick={() => { if (!dirty || confirm('Kaydedilmemiş değişiklikler silinsin mi?')) onClose() }} className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Tariflere dön</button>
      <h1 className="break-words">{initial.id ? initial.ad : 'Yeni tarif'}</h1>
    </div>
    {problems.length > 0 && <ul role="alert" className="grid gap-1 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{problems.map(text => <li key={text}>{text}</li>)}</ul>}

    <section className={`${box} grid gap-4 sm:grid-cols-2`}>
      <Label text="Tarif adı"><input className={field} value={form.ad} maxLength={120} onChange={event => set('ad', event.target.value)} /></Label>
      <Label text="Tür"><select className={field} value={form.kategori} onChange={event => set('kategori', event.target.value)}>{RECIPE_CATEGORIES.map(name => <option key={name}>{name}</option>)}</select></Label>
      <Label text="Süre (dakika)"><input className={field} type="number" min={1} max={2880} value={form.sure_dakika || ''} onChange={event => set('sure_dakika', Math.round(Number(event.target.value)))} /></Label>
      <Label text="Kaç kişilik"><input className={field} type="number" min={1} max={200} value={form.porsiyon || ''} onChange={event => set('porsiyon', Math.round(Number(event.target.value)))} /></Label>
      <Label text="Kısa özet" hint="Sayfanın başında görünür. Ana ölçüyü ve süreyi yazmanız Google için iyidir." wide><textarea className={field} rows={3} maxLength={400} value={form.ozet} onChange={event => set('ozet', event.target.value)} /></Label>
    </section>

    <section className={box} aria-labelledby="malzemeler">
      <h2 id="malzemeler">Malzemeler</h2>
      <p className="mb-3 mt-1 text-sm text-gray-600">Bir malzemeye birden fazla ürün etiketlerseniz sitede açılır liste olur. Yıldızlı ürün seçili gelir.</p>
      <ul className="grid gap-3">{form.malzemeler.map((item, index) => <li key={index} className="grid min-w-0 gap-2 rounded-lg border border-gray-200 p-3">
        <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto]">
          <input className={field} aria-label={`${index + 1}. malzeme ölçüsü`} placeholder="Ölçü (2 su bardağı)" maxLength={80} value={item.olcu} onChange={event => setItem(index, { olcu: event.target.value })} />
          <input className={field} aria-label={`${index + 1}. malzeme adı`} placeholder="Malzeme (ince bulgur)" maxLength={160} value={item.ad} onChange={event => setItem(index, { ad: event.target.value })} />
          <div className="flex gap-1">
            <button type="button" className={small} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`${index + 1}. malzemeyi yukarı taşı`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
            <button type="button" className={small} disabled={index === form.malzemeler.length - 1} onClick={() => move(index, 1)} aria-label={`${index + 1}. malzemeyi aşağı taşı`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
            <button type="button" className={`${small} text-red-700`} onClick={() => set('malzemeler', form.malzemeler.filter((_, i) => i !== index))} aria-label={`${index + 1}. malzemeyi sil`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </div>
        <ProductTags name={item.ad || `${index + 1}. malzeme`} ids={item.urunler} products={products} onChange={urunler => setItem(index, { urunler })} />
      </li>)}</ul>
      <button type="button" className={`${small} mt-3 gap-2 px-4 text-sm`} onClick={() => set('malzemeler', [...form.malzemeler, { olcu: '', ad: '', urunler: [] }])}><Plus className="h-4 w-4" aria-hidden="true" />Malzeme ekle</button>
    </section>

    <section className={`${box} grid gap-4`}>
      <Label text="Hazırlanışı" hint="Her satır bir adımdır. Miktarları adımlarda da yazın."><textarea className={field} rows={9} value={steps} onChange={event => setSteps(event.target.value)} /></Label>
      <Label text="Püf noktası"><textarea className={field} rows={2} maxLength={600} value={form.puf_noktasi} onChange={event => set('puf_noktasi', event.target.value)} /></Label>
    </section>

    <section className={box} aria-labelledby="sorular">
      <h2 id="sorular">Sık sorulan sorular</h2>
      <ul className="mt-3 grid gap-3">{form.sorular.map((item, index) => {
        const change = (next: Partial<typeof item>) => set('sorular', form.sorular.map((row, i) => i === index ? { ...row, ...next } : row))
        return <li key={index} className="grid gap-2 rounded-lg border border-gray-200 p-3">
          <div className="flex gap-2"><input className={field} aria-label={`${index + 1}. soru`} placeholder="Soru" maxLength={200} value={item.soru} onChange={event => change({ soru: event.target.value })} />
            <button type="button" className={`${small} text-red-700`} onClick={() => set('sorular', form.sorular.filter((_, i) => i !== index))} aria-label={`${index + 1}. soruyu sil`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button></div>
          <textarea className={field} aria-label={`${index + 1}. cevap`} placeholder="Cevap" rows={2} maxLength={1000} value={item.cevap} onChange={event => change({ cevap: event.target.value })} />
        </li>
      })}</ul>
      {form.sorular.length < 12 && <button type="button" className={`${small} mt-3 gap-2 px-4 text-sm`} onClick={() => set('sorular', [...form.sorular, { soru: '', cevap: '' }])}><Plus className="h-4 w-4" aria-hidden="true" />Soru ekle</button>}
    </section>

    <section className={`${box} grid gap-4`}>
      <h2>Fotoğraf</h2>
      <ImageUpload bucketName="site-assets" existingImages={images} previewFit="cover" onUploadComplete={urls => setForm(current => urls[0] === (current.gorsel_url || undefined) ? current
        : { ...current, gorsel_url: urls[0] || null, gorsel_atif: '', gorsel_atif_url: null })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Fotoğrafı çeken / lisans" hint="Kendi fotoğrafınızda boş bırakın."><input className={field} maxLength={200} value={form.gorsel_atif} onChange={event => set('gorsel_atif', event.target.value)} /></Label>
        <Label text="Fotoğraf kaynağı bağlantısı"><input className={field} type="url" maxLength={600} value={form.gorsel_atif_url || ''} onChange={event => set('gorsel_atif_url', event.target.value)} /></Label>
      </div>
    </section>

    <section className={`${box} grid gap-4 sm:grid-cols-2`}>
      <h2 className="sm:col-span-2">Google ve yayın</h2>
      <Label text="Google başlığı" hint={`Boşsa "${form.ad || 'Tarif adı'} Tarifi" kullanılır. En iyisi 60 karakterin altı (${form.seo_baslik.length}).`}><input className={field} maxLength={120} value={form.seo_baslik} onChange={event => set('seo_baslik', event.target.value)} /></Label>
      <Label text="Sayfa adresi" hint={`/tarif/${slugify(form.slug || form.ad) || '…'}${initial.durum === 'yayinda' ? ' · Yayındaki adresi değiştirirseniz eski bağlantılar çalışmaz.' : ''}`}><input className={field} maxLength={100} value={form.slug} onChange={event => set('slug', event.target.value)} /></Label>
      <Label text="Google açıklaması" hint={`Boşsa kısa özet kullanılır (${form.seo_aciklama.length}).`} wide><textarea className={field} rows={2} maxLength={300} value={form.seo_aciklama} onChange={event => set('seo_aciklama', event.target.value)} /></Label>
      <Label text="Durum"><select className={field} value={form.durum} onChange={event => set('durum', event.target.value as RecipeForm['durum'])}><option value="taslak">Taslak (sitede görünmez)</option><option value="yayinda">Yayında</option></select></Label>
      <Label text="Sıra" hint="Küçük sayı önce gelir. İlk üç tarif ana sayfada görünür."><input className={field} type="number" value={form.sira} onChange={event => set('sira', Math.round(Number(event.target.value)))} /></Label>
    </section>
    <div className="sticky bottom-0 z-10 -mx-4 border-t border-gray-200 bg-white p-3 sm:mx-0 sm:rounded-lg sm:border">
      <button type="submit" disabled={saving} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand px-6 text-white disabled:opacity-50 sm:w-auto"><Save className="h-5 w-5" aria-hidden="true" />{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
    </div>
  </form>
}

function Label({ text, hint, wide, children }: { text: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={`block min-w-0 text-sm ${wide ? 'sm:col-span-2' : ''}`}><span className="mb-1 block font-medium">{text}</span>{children}{hint && <span className="mt-1 block break-words text-xs text-gray-600">{hint}</span>}</label>
}

function ProductTags({ name, ids, products, onChange }: { name: string; ids: string[]; products: Product[]; onChange: (ids: string[]) => void }) {
  const [search, setSearch] = useState('')
  const words = lower(search).split(/\s+/).filter(Boolean)
  const found = words.length ? products.filter(product => !ids.includes(product.id) && words.every(word => lower(`${product.urun_adi} ${product.marka}`).includes(word))).slice(0, 8) : []
  const label = (product?: Product) => product ? `${displayName(product.urun_adi)}${product.marka ? ` (${displayName(product.marka)})` : ''}` : 'Silinmiş ürün'
  return <div className="grid min-w-0 gap-2">
    {ids.length > 0 && <ul className="flex flex-wrap gap-2">{ids.map((id, index) => {
      const product = products.find(row => row.id === id)
      return <li key={id} className="flex min-w-0 max-w-full items-center rounded-full bg-[#f8e7dc] pl-1 text-sm text-[#7d2f1c]">
        <button type="button" disabled={index === 0} onClick={() => onChange([id, ...ids.filter(other => other !== id)])} className="inline-flex min-h-11 min-w-9 items-center justify-center" aria-label={index ? `${label(product)} ürününü ilk sıraya al` : `${label(product)} ilk sırada`}><Star className="h-4 w-4" fill={index ? 'none' : 'currentColor'} aria-hidden="true" /></button>
        <span className="min-w-0 break-words py-1">{label(product)}{product && !product.aktif_durum && ' · satışta değil'}</span>
        <button type="button" onClick={() => onChange(ids.filter(other => other !== id))} className="inline-flex min-h-11 min-w-10 items-center justify-center" aria-label={`${label(product)} etiketini kaldır`}><X className="h-4 w-4" aria-hidden="true" /></button>
      </li>
    })}</ul>}
    {ids.length < 20 && <input className={field} type="search" aria-label={`${name} için ürün ara`} placeholder="Ürün etiketle: ürün adı yazın" value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      if (found[0]) { onChange([...ids, found[0].id]); setSearch('') }
    }} />}
    {words.length > 0 && <ul className="grid overflow-hidden rounded-lg border border-gray-200">{found.map(product => <li key={product.id}><button type="button" onClick={() => { onChange([...ids, product.id]); setSearch('') }} className="min-h-11 w-full break-words px-3 py-2 text-left text-sm hover:bg-gray-50">{label(product)}{!product.aktif_durum && ' · satışta değil'}</button></li>)}
      {!found.length && <li className="p-3 text-sm text-gray-600">Ürün bulunamadı.</li>}</ul>}
  </div>
}
