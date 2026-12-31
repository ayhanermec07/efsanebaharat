import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Edit, Eye, EyeOff, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import HomeHero from '../../components/HomeHero'
import { ImageUpload } from '../../components/ImageUpload'
import { SiteImage } from '../../components/SiteImage'
import { useTheme } from '../../contexts/ThemeContext'
import { loadAdminProducts, type AdminProduct } from '../../lib/admin-product-list'
import type { RecipeCard } from '../../lib/recipe'
import { loadRecipes } from '../../lib/recipes'
import { categoryPathMap, displayName } from '../../lib/seo-paths.mjs'
import { supabase } from '../../lib/supabase'
import { useCategories } from '../../lib/use-categories'
import { DEFAULT_VITRIN, emptySlide, readVitrin, shortTitle, siteLink, VITRIN_LIMIT, VITRIN_MAX, vitrinProblems, type VitrinSlide } from '../../lib/vitrin'

const field = 'min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm'
const small = 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white disabled:opacity-40'
const box = 'min-w-0 rounded-lg bg-white p-4 shadow-sm sm:p-5'
const lower = (text: string) => text.toLocaleLowerCase('tr')
const title = (slide: VitrinSlide) => `${slide.baslik} ${slide.vurgu}`.trim()
const PAGES = [['/urunler', 'Tüm ürünler'], ['/en-cok-satan', 'Çok satanlar'], ['/kampanyalar', 'Kampanyalar'], ['/tarifler', 'Tarif defteri']]

export default function Vitrin() {
  const { updateVitrin } = useTheme()
  const [slides, setSlides] = useState<VitrinSlide[]>([])
  const [products, setProducts] = useState<AdminProduct[]>([])
  const [recipes, setRecipes] = useState<RecipeCard[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [editing, setEditing] = useState<VitrinSlide | null>(null)
  const [busy, setBusy] = useState(false)

  // Kayıt okunamadan düzenleme açılmaz; yoksa hazır üçlü kayıtlı banner'ların üzerine yazılabilir.
  const load = useCallback(async () => {
    try {
      const [{ data, error }, list, recipeList] = await Promise.all([
        supabase.from('site_settings').select('setting_value').eq('setting_key', 'vitrin').maybeSingle(), loadAdminProducts(), loadRecipes(),
      ])
      if (error) throw error
      const saved = readVitrin(data?.setting_value)
      setSlides(saved.length ? saved : DEFAULT_VITRIN)
      setProducts(list)
      setRecipes(recipeList)
      setState('ready')
    } catch (error) {
      console.error('Banner ayarları yüklenemedi:', error)
      setState('error')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  async function persist(next: VitrinSlide[], message: string) {
    if (!next.some(slide => slide.aktif)) { toast.error('En az bir banner görünür kalmalı.'); return false }
    setBusy(true)
    try {
      await updateVitrin(next)
      setSlides(next)
      toast.success(message)
      return true
    } catch {
      toast.error('Kaydedilemedi. Bağlantıyı ve oturumunuzu kontrol edin.')
      return false
    } finally { setBusy(false) }
  }

  const move = (index: number, by: number) => {
    const next = [...slides]
    const [slide] = next.splice(index, 1)
    next.splice(index + by, 0, slide)
    void persist(next, 'Sıra değişti.')
  }
  const close = () => { setEditing(null); window.scrollTo(0, 0) }
  const missing = DEFAULT_VITRIN.filter(slide => !slides.some(row => row.id === slide.id))
  const full = slides.length >= VITRIN_LIMIT

  if (editing) return <SlideEditor key={editing.id} initial={editing} isNew={!slides.some(slide => slide.id === editing.id)} products={products} recipes={recipes} saving={busy} onClose={close} onSave={async slide => {
    const known = slides.some(row => row.id === slide.id)
    if (await persist(known ? slides.map(row => row.id === slide.id ? slide : row) : [...slides, slide], 'Banner kaydedildi.')) close()
  }} />

  return <div className="min-w-0">
    <div className="mb-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <h1>Ana Sayfa Banner</h1>
      <button type="button" onClick={() => { setEditing(emptySlide(crypto.randomUUID())); window.scrollTo(0, 0) }} disabled={state !== 'ready' || full} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-white disabled:opacity-50"><Plus className="h-5 w-5" aria-hidden="true" />Yeni banner</button>
    </div>
    <p className="mb-5 max-w-3xl text-sm text-gray-600">Ana sayfanın en üstünde oklarla gezilen ürünler. İlk sıradaki banner sayfa açılınca görünür. Satıştan kalkan ürünün banner’ı kendiliğinden gizlenir, ürün satışa dönünce yeniden görünür.</p>
    {state === 'loading' ? <div role="status" className={box}>Banner’lar yükleniyor…</div>
      : state === 'error' ? <div role="alert" className={`${box} text-red-700`}>Banner’lar yüklenemedi. <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => { setState('loading'); void load() }}>Tekrar dene</button></div>
      : <>
        <ul className="grid gap-2">{slides.map((slide, index) => {
          const product = products.find(row => row.id === slide.urunId)
          const offSale = Boolean(slide.urunId) && !product?.aktif_durum
          const badge = !slide.aktif ? ['bg-gray-100 text-gray-700', 'Gizli'] : offSale ? ['bg-amber-100 text-amber-900', 'Ürün satışta değil, görünmüyor'] : ['bg-green-100 text-green-800', 'Görünüyor']
          return <li key={slide.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg bg-white p-3 shadow-sm">
            <SiteImage variant="thumb" src={slide.gorsel} alt="" sizes="64px" className={`h-16 w-16 shrink-0 rounded-full bg-[#fdf6e6] ${slide.yerlesim === 'sigdir' ? 'object-contain p-1 mix-blend-multiply' : 'object-cover'}`} style={{ objectPosition: `${slide.konum}% ${slide.konum}%` }} />
            <div className="min-w-0 flex-1 basis-44"><p className="break-words font-semibold">{index + 1}. {slide.urunAdi}</p><p className="break-words text-xs text-gray-600">{title(slide)}</p></div>
            <span className={`rounded-full px-2 py-1 text-xs ${badge[0]}`}>{badge[1]}</span>
            <div className="flex flex-wrap gap-1">
              <button type="button" className={small} disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`${slide.urunAdi} yukarı taşı`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
              <button type="button" className={small} disabled={busy || index === slides.length - 1} onClick={() => move(index, 1)} aria-label={`${slide.urunAdi} aşağı taşı`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
              <button type="button" className={small} disabled={busy} onClick={() => { void persist(slides.map(row => row.id === slide.id ? { ...row, aktif: !row.aktif } : row), slide.aktif ? 'Banner gizlendi.' : 'Banner görünür.') }} aria-label={`${slide.urunAdi} ${slide.aktif ? 'gizle' : 'göster'}`}>{slide.aktif ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}</button>
              <button type="button" className={`${small} gap-1 px-3 text-sm`} disabled={busy} onClick={() => { setEditing(slide); window.scrollTo(0, 0) }} aria-label={`${slide.urunAdi} düzenle`}><Edit className="h-4 w-4" aria-hidden="true" />Düzenle</button>
              <button type="button" className={`${small} text-red-700`} disabled={busy} onClick={() => { if (confirm(`"${slide.urunAdi}" banner'ı silinsin mi? Yalnız ana sayfadan kaldırmak için gizleyebilirsiniz.`)) void persist(slides.filter(row => row.id !== slide.id), 'Banner silindi.') }} aria-label={`${slide.urunAdi} sil`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </li>
        })}</ul>
        {full && <p className="mt-3 text-sm text-gray-600">En fazla {VITRIN_LIMIT} banner eklenebilir.</p>}
        {missing.length > 0 && slides.length + missing.length <= VITRIN_LIMIT && <button type="button" className={`${small} mt-3 gap-2 px-4 text-sm`} disabled={busy} onClick={() => { void persist([...slides, ...missing], 'Hazır banner’lar geri geldi.') }}><RotateCcw className="h-4 w-4" aria-hidden="true" />Silinen hazır banner’ları geri getir</button>}
      </>}
  </div>
}

function SlideEditor({ initial, isNew, products, recipes, saving, onClose, onSave }: {
  initial: VitrinSlide; isNew: boolean; products: AdminProduct[]; recipes: RecipeCard[]; saving: boolean; onClose: () => void; onSave: (slide: VitrinSlide) => Promise<void>
}) {
  const [form, setForm] = useState(initial)
  const [tried, setTried] = useState(false)
  const problems = tried ? vitrinProblems(form) : []
  const images = useMemo(() => form.gorsel ? [form.gorsel] : [], [form.gorsel])
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const set = <K extends keyof VitrinSlide>(key: K, value: VitrinSlide[K]) => setForm(current => ({ ...current, [key]: value }))

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function pick(product: AdminProduct) {
    const name = shortTitle(displayName(product.urun_adi), VITRIN_MAX.urunAdi)
    let photo = product.gorsel
    if (!photo) {
      const { data } = await supabase.from('urun_gorselleri').select('gorsel_url').eq('urun_id', product.id).order('sira_no').limit(1)
      photo = data?.[0]?.gorsel_url || null
    }
    // Yöneticinin yazdığı başlık korunur; yalnız boş ya da önceki üründen gelen başlık değişir.
    setForm(current => {
      const auto = !title(current) || current.vurgu === shortTitle(current.urunAdi)
      return { ...current, urunId: product.id, urunAdi: name, gorsel: photo || '', yerlesim: 'sigdir', konum: 50, buyukluk: 100, ...(auto && { baslik: current.baslik || 'Keşfedin', vurgu: shortTitle(name) }) }
    })
    if (!photo) toast('Bu ürünün fotoğrafı yok; aşağıdan ekleyin.')
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    setTried(true)
    if (vitrinProblems(form).length) { window.scrollTo(0, 0); return }
    void onSave({ ...form, baglanti: siteLink(form.baglanti) ?? '' })
  }

  const product = products.find(row => row.id === form.urunId)
  return <form onSubmit={save} className="grid min-w-0 gap-4">
    <div>
      <button type="button" onClick={() => { if (!dirty || confirm('Kaydedilmemiş değişiklikler silinsin mi?')) onClose() }} className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Banner’lara dön</button>
      <h1 className="break-words">{isNew ? 'Yeni banner' : `${initial.urunAdi} banner’ı`}</h1>
    </div>
    {problems.length > 0 && <ul role="alert" className="grid gap-1 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{problems.map(text => <li key={text}>{text}</li>)}</ul>}
    <section className="min-w-0" aria-label="Önizleme">
      <p className="mb-1 text-sm font-medium">Önizleme</p>
      <Preview slide={form} />
    </section>

    <section className={`${box} grid gap-4`} aria-labelledby="banner-urun">
      <div><h2 id="banner-urun">Ürün</h2><p className="mt-1 text-sm text-gray-600">Ürünü seçince adı, fotoğrafı ve bağlantısı kendiliğinden dolar.</p></div>
      {form.urunId && <p className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-[#f8e7dc] pl-3 text-sm text-[#7d2f1c]"><span className="min-w-0 break-words py-2">{product ? displayName(product.urun_adi) : 'Silinmiş ürün'}{!product?.aktif_durum && ' · satışta değil, ana sayfada görünmez'}</span>
        <button type="button" onClick={() => set('urunId', null)} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center" aria-label="Ürün seçimini kaldır"><X className="h-4 w-4" aria-hidden="true" /></button></p>}
      <ProductSearch products={products} onPick={row => { void pick(row) }} />
      <Label text="Fotoğrafın altındaki ad" hint={form.urunId ? 'Dokununca ürünün sayfası açılır.' : 'Ürün seçmezseniz dokununca bu adla arama açılır.'}><input className={field} maxLength={VITRIN_MAX.urunAdi} value={form.urunAdi} onChange={event => set('urunAdi', event.target.value)} /></Label>
    </section>

    <section className={`${box} grid gap-4 sm:grid-cols-2`} aria-labelledby="banner-yazi">
      <h2 id="banner-yazi" className="sm:col-span-2">Yazılar</h2>
      <Label text="Başlık, ilk satır" hint={`Yeşil yazılır (${form.baslik.length}/${VITRIN_MAX.baslik}).`}><input className={field} maxLength={VITRIN_MAX.baslik} value={form.baslik} onChange={event => set('baslik', event.target.value)} /></Label>
      <Label text="Başlık, ikinci satır" hint={`Kiremit renginde yazılır (${form.vurgu.length}/${VITRIN_MAX.vurgu}).`}><input className={field} maxLength={VITRIN_MAX.vurgu} value={form.vurgu} onChange={event => set('vurgu', event.target.value)} /></Label>
      <Label text="Kısa açıklama" hint={`İsteğe bağlı (${form.metin.length}/${VITRIN_MAX.metin}).`} wide><textarea className={field} rows={2} maxLength={VITRIN_MAX.metin} value={form.metin} onChange={event => set('metin', event.target.value)} /></Label>
      <Label text="Düğme yazısı"><input className={field} maxLength={VITRIN_MAX.dugme} value={form.dugme} onChange={event => set('dugme', event.target.value)} /></Label>
      <LinkPicker value={form.baglanti} hasProduct={Boolean(form.urunId)} recipes={recipes} onChange={value => set('baglanti', value)} />
    </section>

    <section className={`${box} grid gap-4`} aria-labelledby="banner-foto">
      <h2 id="banner-foto">Fotoğraf</h2>
      <ImageUpload bucketName="site-assets" existingImages={images} previewFit="contain" onUploadComplete={urls => set('gorsel', urls[0] || '')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Yerleşim" hint="Beyaz zeminli paket fotoğrafında tamamını gösterin."><select className={field} value={form.yerlesim} onChange={event => set('yerlesim', event.target.value as VitrinSlide['yerlesim'])}><option value="sigdir">Fotoğrafın tamamını göster</option><option value="doldur">Çerçeveyi doldur</option></select></Label>
        <Label text="Çevresindeki süs"><select className={field} value={form.motif} onChange={event => set('motif', event.target.value as VitrinSlide['motif'])}><option value="baharat">Tarçın ve anason</option><option value="cicek">Çiçek ve tarçın</option><option value="yok">Süs olmasın</option></select></Label>
        {form.yerlesim === 'sigdir' && <Label text={`Fotoğrafın büyüklüğü (%${form.buyukluk})`} hint="Çevresinde boşluk kalan ürünü büyütebilirsiniz." wide><input className="min-h-11 w-full" type="range" min={60} max={180} step={5} value={form.buyukluk} onChange={event => set('buyukluk', Number(event.target.value))} /></Label>}
        {form.yerlesim === 'doldur' && <Label text="Fotoğrafın görünen bölümü" hint="Sola çekince sol ya da üst, sağa çekince sağ ya da alt bölüm görünür." wide><input className="min-h-11 w-full" type="range" min={0} max={100} value={form.konum} onChange={event => set('konum', Number(event.target.value))} /></Label>}
      </div>
    </section>
    <div className="sticky bottom-0 z-10 -mx-4 border-t border-gray-200 bg-white p-3 sm:mx-0 sm:rounded-lg sm:border">
      <button type="submit" disabled={saving} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand px-6 text-white disabled:opacity-50 sm:w-auto"><Save className="h-5 w-5" aria-hidden="true" />{saving ? 'Kaydediliyor…' : 'Kaydet ve yayınla'}</button>
    </div>
  </form>
}

/** Ana sayfadaki bileşenin kendisi, ekran genişliğinde çizilip kutuya küçültülür. */
function Preview({ slide }: { slide: VitrinSlide }) {
  const frame = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ box: 0, screen: 1 })
  useEffect(() => {
    const measure = () => { if (frame.current) setSize({ box: frame.current.clientWidth, screen: document.documentElement.clientWidth }) }
    const observer = new ResizeObserver(measure)
    if (frame.current) observer.observe(frame.current)
    window.addEventListener('resize', measure)
    return () => { observer.disconnect(); window.removeEventListener('resize', measure) }
  }, [])
  const shown = useMemo(() => [{ ...slide, urunAdi: slide.urunAdi || 'Ürün adı', baslik: slide.baslik || (slide.vurgu ? '' : 'Başlık'), dugme: slide.dugme || 'Düğme' }], [slide])
  return <div ref={frame} className="overflow-hidden rounded-lg border border-gray-200">
    <div ref={element => element?.setAttribute('inert', '')} aria-hidden="true" style={{ width: size.screen, zoom: size.box / size.screen }}>{size.box > 0 && <HomeHero slides={shown} />}</div>
  </div>
}

function LinkPicker({ value, hasProduct, recipes, onChange }: { value: string; hasProduct: boolean; recipes: RecipeCard[]; onChange: (value: string) => void }) {
  const { categories } = useCategories()
  const paths = categoryPathMap(categories)
  const categoryLinks = categories.map(row => [paths.get(row.id) || '', row.kategori_adi]).filter(([path]) => path).sort((a, b) => a[1].localeCompare(b[1], 'tr'))
  const recipeLinks = recipes.map(row => [`/tarif/${row.slug}`, row.ad]).sort((a, b) => a[1].localeCompare(b[1], 'tr'))
  const other = value !== '' && ![...PAGES, ...categoryLinks, ...recipeLinks].some(([path]) => path === value)
  const options = (links: string[][]) => links.map(([path, name]) => <option key={path} value={path}>{name}</option>)
  return <div className="grid min-w-0 content-start gap-2">
    <Label text="Düğme nereye gitsin"><select className={field} value={other ? 'baska' : value} onChange={event => onChange(event.target.value === 'baska' ? '/' : event.target.value)}>
      <option value="">{hasProduct ? 'Seçilen ürünün sayfası' : 'Ürün adıyla arama'}</option>
      <optgroup label="Sayfalar">{options(PAGES)}</optgroup>
      <optgroup label="Kategoriler">{options(categoryLinks)}</optgroup>
      <optgroup label="Tarifler">{options(recipeLinks)}</optgroup>
      <option value="baska">Başka bir adres…</option>
    </select></Label>
    {other && <input className={field} aria-label="Düğme adresi" placeholder="/urunler" maxLength={VITRIN_MAX.baglanti} value={value} onChange={event => onChange(event.target.value)} />}
  </div>
}

function ProductSearch({ products, onPick }: { products: AdminProduct[]; onPick: (product: AdminProduct) => void }) {
  const [search, setSearch] = useState('')
  const words = lower(search).split(/\s+/).filter(Boolean)
  const found = words.length ? products.filter(product => words.every(word => lower(`${product.urun_adi} ${product.marka}`).includes(word))).sort((a, b) => Number(b.aktif_durum) - Number(a.aktif_durum)).slice(0, 8) : []
  const pick = (product: AdminProduct) => { onPick(product); setSearch('') }
  return <div className="grid min-w-0 gap-2">
    <input className={field} type="search" aria-label="Ürün ara" placeholder="Ürün ara: adını yazın" value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      if (found[0]) pick(found[0])
    }} />
    {words.length > 0 && <ul className="grid overflow-hidden rounded-lg border border-gray-200">{found.map(product => <li key={product.id}><button type="button" onClick={() => pick(product)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50">
      <SiteImage variant="thumb" src={product.gorsel || ''} alt="" sizes="40px" className="h-10 w-10 shrink-0 rounded object-contain" />
      <span className="min-w-0 break-words">{displayName(product.urun_adi)}{product.marka && ` (${displayName(product.marka)})`}{!product.aktif_durum && ' · satışta değil'}</span></button></li>)}
      {!found.length && <li className="p-3 text-sm text-gray-600">Ürün bulunamadı.</li>}</ul>}
  </div>
}

function Label({ text, hint, wide, children }: { text: string; hint?: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={`block min-w-0 text-sm ${wide ? 'sm:col-span-2' : ''}`}><span className="mb-1 block font-medium">{text}</span>{children}{hint && <span className="mt-1 block break-words text-xs text-gray-600">{hint}</span>}</label>
}
