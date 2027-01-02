import { expect, test, type Page } from '@playwright/test'

const origin = `http://127.0.0.1:${process.env.TASARIM_PORT || 4192}`
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const now = '2026-10-10T10:00:00Z'
const categories = [['Baharatlar', null], ['Toz Baharatlar', 1], ['Bitki Çayları', null], ['Kişisel Bakım ve Kozmetik', null]]
  .map(([name, parent], i) => ({ id: id(i + 1), kategori_adi: name, ust_kategori_id: parent ? id(1) : null, sira_no: i, aktif_durum: true, urun_detay_temasi: null, banner_temasi: null }))
const photo = `${origin}/qa-product.svg`
const names = ['PUL BİBER', 'ZERDEÇAL TOZ', 'KARIŞIK BİTKİ ÇAYI UZUN İSİMLİ PAKETLİ ÜRÜN 250 GR', 'GONCA GÜL', 'KEKİK YAPRAK', 'SUMAK', 'IHLAMUR', 'GÜL SUYU']
const stocks = names.flatMap((_, i) => [1, 2].slice(0, i ? 1 : 2).map(size => ({ id: id(100 + i * 10 + size), urun_id: id(50 + i), birim_turu: 'gr', birim_adedi: size * 250, birim_adedi_turu: 'gr',
  fiyat: 100 * size + i, stok_miktari: 50, min_siparis_miktari: 1, stok_grubu: 'hepsi', aktif_durum: true })))
const products = names.map((name, i) => ({ id: id(50 + i), urun_adi: name, kategori_id: id(i % 3 === 2 ? 3 : 2), marka_id: null, aktif_durum: true, aciklama: 'Örnek ürün açıklaması.',
  ana_gorsel_url: i === 3 ? null : photo, kategoriler: categories[i % 3 === 2 ? 2 : 1], markalar: null, urun_stoklari: stocks.filter(stock => stock.urun_id === id(50 + i)),
  urun_gorselleri: i === 3 ? [] : [{ id: id(80 + i), urun_id: id(50 + i), gorsel_url: photo, sira_no: 0 }] }))
const campaign = { id: id(5), kod: 'DENEME10', ad: 'Örnek kampanya', aktif: true, kapsam: 'kategori', kategori_id: id(1), indirim_tipi: 'yuzde', indirim_degeri: 10, min_sepet_tutari: 0, hedef_grup: 'hepsi',
  baslangic_tarihi: '2026-01-01T00:00:00Z', bitis_tarihi: '2099-01-01T00:00:00Z', aciklama: 'Baharatlarda geçerlidir.', anasayfada_goster: true }
/** Listede görünmez; yalnız tek kullanımlık kodla açılır. */
const gizli = { ...campaign, id: id(7), kod: 'GIZLI', ad: 'Gizli kampanya', kapsam: 'tum_urunler', kategori_id: null, tek_kullanimlik: true, anasayfada_goster: false }
const order = { id: id(555), siparis_no: 'EB-ORNEK-000123', olusturma_tarihi: now, siparis_durumu: 'hazirlaniyor', payment_method: 'paytr', odeme_durumu: 'odendi', toplam_tutar: 425, kargo_durumu: 'kargoda',
  kargo_firmasi: 'aras', kargo_takip_no: '0000000001', adres: 'Örnek adres', telefon: '0500' }
const bakiyeKampanya = { id: id(800), ad: 'Yılbaşı yüklemesi', alt_tutar: 1000, hediye_turu: 'tutar', hediye_degeri: 100, hedef: 'hepsi', baslangic: '2026-01-01T00:00:00Z', bitis: null, aktif: true }
const bakiyeTalebi = { id: id(801), talep_no: 'BK1001', musteri_id: id(98), tutar: 1000, durum: 'bekliyor', dekont_adi: 'cok-uzun-adli-banka-dekontu-aralik-2026-ornek-musteri.pdf', musteri_notu: 'Havaleyi ortağım yaptı.', kampanya_anlik: [bakiyeKampanya],
  onaylanan_tutar: null, hediye_tutar: null, karar_notu: null, karar_tarihi: null, olusturma_tarihi: now }
const bakiyeHareketi = { id: id(810), sira: 1, musteri_id: id(98), tur: 'elle_yukleme', ana_tutar: 1000, hediye_tutar: 100, ana_sonra: 1000, hediye_sonra: 100, aciklama: 'Elden alındı', geri_alinan_id: null, olusturma_tarihi: now }
const bakiyeMusterisi = { id: id(98), user_id: id(99), ad: 'Örnek', soyad: 'Müşteri', email: 'ornek@example.test', bayi_unvani: null, musteri_tipi: 'bayi', aktif_durum: true }
const recipe = { id: id(900), slug: 'gullu-limonata', ad: 'Güllü limonata', kategori: 'İçecek', ozet: '6 gül goncası, 2 limon ve 2 su bardağı suyla 20 dakikada hazırlanır.', sure_dakika: 20, porsiyon: 2,
  malzemeler: [{ olcu: '6 adet', ad: 'yenilebilir kuru gül goncası', urunler: [id(53)] }, { olcu: '1 tatlı kaşığı', ad: 'üzerine serpmek için çok ince çekilmiş pul biber', urunler: [id(50), id(52), id(55)] }, { olcu: '2 adet', ad: 'limon', urunler: [] }],
  adimlar: ['6 goncayı 1 su bardağı sıcak suda 5 dakika demleyin.', 'Limon suyunu ekleyin.'], puf_noktasi: 'Fazla demlemeyin.', sorular: [{ soru: 'Saklanır mı?', cevap: 'Bir gün.' }], gorsel_url: photo,
  gorsel_atif: 'Örnek Fotoğrafçı, CC BY-SA 4.0', gorsel_atif_url: 'https://example.test/foto', seo_baslik: '', seo_aciklama: '', durum: 'yayinda', sira: 10, created_at: now, updated_at: now }
const recipes = [recipe, { ...recipe, id: id(901), slug: 'kisir', ad: 'Çok uzun adlı nar ekşili ve bol yeşillikli kısır', kategori: 'Pilav, meze ve salata', sira: 20 }, { ...recipe, id: id(902), slug: 'taslak-tarif', ad: 'Taslak tarif', durum: 'taslak', sira: 30 }]
const user = { id: id(99), aud: 'authenticated', role: 'authenticated', email: 'ornek@example.test', user_metadata: {}, app_metadata: {}, created_at: now }

const errors = new WeakMap<Page, string[]>()
const roles = new WeakMap<Page, string>()
/** Bakiye yetkisi verilen sayfalarda müşterinin yatırdığı tutar. */
const balances = new WeakMap<Page, number>()
const sent = new WeakMap<Page, Array<{ name: string; body: Record<string, unknown> }>>()
/** Yönetimden kaydedilen ana sayfa banner'ları ve satıştan kalkan ürünler. */
const vitrins = new WeakMap<Page, any[]>()
const offSale = new WeakMap<Page, string[]>()
/** Yönetimde seçilen önerilen ürünler. */
const picks = new WeakMap<Page, string[]>()
type Cart = Array<{ id: string; stok_varyant_id: string; miktar: number }>

test.beforeEach(async ({ page }) => {
  const found: string[] = []
  errors.set(page, found)
  sent.set(page, [])
  page.on('pageerror', error => found.push(error.message))
  const cart: Cart = []
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    if (path === '/qa-product.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect x="60" y="40" width="280" height="520" rx="30" fill="#b87950"/></svg>' })
    if (url.origin === origin) return route.continue()
    if (url.origin !== 'http://127.0.0.1:54321') return route.abort()
    const json = (value: unknown) => route.fulfill({ json: value })
    const filter = (rows: Array<Record<string, unknown>>) => {
      const result = [...url.searchParams].reduce((list, [key, value]) => value.startsWith('eq.') ? list.filter(row => !(key in row) || `eq.${row[key]}` === value)
        : value.startsWith('in.(') ? list.filter(row => !(key in row) || value.slice(4, -1).replaceAll('"', '').split(',').includes(String(row[key]))) : list, rows)
      return json(request.headers().accept?.includes('object') ? result[0] ?? null : result)
    }
    if (path.endsWith('/public-catalog')) {
      const q = (url.searchParams.get('q') || '').toLocaleLowerCase('tr'), kategori = url.searchParams.get('kategori')
      const rows = products.filter(product => (!q || product.urun_adi.toLocaleLowerCase('tr').includes(q)) && (!kategori || product.kategori_id === kategori || categories.find(c => c.id === product.kategori_id)?.ust_kategori_id === kategori))
      return json({ data: { urunler: rows.slice(0, Number(url.searchParams.get('limit')) || 24), toplam: rows.length, sonrakiImlec: null, kampanya: null, kampanyaGecersiz: false, fiyatGrubu: 'musteri', kategoriler: categories, markalar: [] } })
    }
    if (path.endsWith('/xml-musteri-siparis')) {
      const role = roles.get(page), action = request.postDataJSON()?.action
      if (action === 'options') return json({ data: { packaging_fee: 15, dropshipping_fee: 0, platforms: [{ id: 'kendim', label: 'Kendim için', pdf_required: false }, { id: 'trendyol', label: 'Trendyol', pdf_required: false }, { id: 'hepsiburada', label: 'Hepsiburada', pdf_required: true }],
        carriers: [{ id: 'aras', label: 'Aras Kargo' }, { id: 'yurtici', label: 'Yurtiçi Kargo' }] } })
      if (action !== 'profile') { sent.get(page)!.push({ name: String(action), body: request.postDataJSON() }); return json({ data: action === 'list' || action === 'orders' ? [] : { siparisNo: 'EB-XML-1' } }) }
      return json({ data: role ? { id: id(98), ad: 'Örnek', soyad: 'Müşteri', musteri_tipi: role === 'admin' ? 'musteri' : role, aktif_durum: true, isAdmin: role === 'admin', telefon: '0500 000 00 00', adres: 'Örnek Mah. No: 1' } : null })
    }
    if (path.endsWith('/rpc/viewer_stock_prices')) return json(stocks.map(stock => ({ stok_id: stock.id, id: stock.id, fiyat: stock.fiyat })))
    if (path.endsWith('/rpc/admin_retail_pricing')) return json({ marj: 1.7, yuvarlama: 5, marka: {}, kategori: {} })
    if (path.endsWith('/rpc/admin_stock_prices')) return json(stocks.map(stock => ({ id: stock.id, fiyat: 280, perakende_fiyat: null, otomatik_perakende: 480, uygulanan_marj: 1.7, marj_kaynagi: 'genel' })))
    if (path.endsWith('/rpc/stock_availability')) return json(stocks.map(stock => ({ stok_id: stock.id, id: stock.id, durum: 'var', stokta: true, in_stock: true })))
    if (path.endsWith('_cart_item') || path.endsWith('/clear_cart_items')) {
      const body = request.postDataJSON() || {}, at = cart.findIndex(line => line.stok_varyant_id === body.p_stok_varyant_id)
      if (path.endsWith('/clear_cart_items')) cart.length = 0
      else if (path.endsWith('/remove_cart_item')) cart.splice(at, 1)
      else if (at < 0) cart.push({ id: id(700 + cart.length), stok_varyant_id: body.p_stok_varyant_id, miktar: body.p_miktar })
      else cart[at].miktar = path.endsWith('/add_cart_item') ? cart[at].miktar + body.p_miktar : body.p_miktar
      return json(null)
    }
    if (path.endsWith('/sepet_items')) return json(cart.map(line => { const stock = stocks.find(row => row.id === line.stok_varyant_id)!
      return { ...stock, ...line, musteri_id: id(98), birim_fiyat: stock.fiyat, urunler: products.find(product => product.id === stock.urun_id) } }))
    if (path.endsWith('/paytr-payment')) {
      const body = request.postDataJSON()
      sent.get(page)!.push({ name: 'odeme', body })
      if (body.kampanyaKodu === 'GIZLI-YARIS') return route.fulfill({ status: 409, json: { error: { code: 'CAMPAIGN_CODE_USED', message: 'Bu kod daha önce kullanılmış.' } } })
      if (body.phase === 'preview') return json({ review_id: id(900), expires_at: '2099-01-01T00:00:00Z', snapshot: { version: '1', audience: 'b2c', currency: 'TRY', vat_included: true, payment_method: body.paymentMethod,
        seller: {}, buyer: { name: 'Örnek Müşteri', address: 'Örnek Mah. No: 1', phone: '0500 000 00 00' }, items: [], totals: { subtotal: 105, discount: 0, shipping_fee: 150, total: 255 }, documents: { 'on-bilgilendirme': 'Örnek ön bilgilendirme metni.', 'mesafeli-satis-sozlesmesi': 'Örnek sözleşme metni.' } } })
      cart.length = 0
      return json({ action: 'order_created', siparis_id: order.id })
    }
    if (path.endsWith('/rpc/bakiye_hedefim')) return json(balances.has(page) ? roles.get(page) : null)
    if (path.endsWith('/functions/v1/bakiye') || path.includes('/rpc/bakiye_')) {
      const name = path.split('/').pop()!
      sent.get(page)!.push({ name, body: request.postDataJSON() })
      return json(name === 'bakiye' ? { data: { id: id(802), talepNo: 'BK1002', tutar: 1500, durum: 'bekliyor' } } : name === 'bakiye_talep_karar' ? { durum: 'onaylandi', tutar: 1200, hediye: 100 } : {})
    }
    if (path.includes('/rest/v1/bakiye_') && (balances.has(page) || roles.get(page) === 'admin')) {
      const table = path.split('/').pop()
      if (request.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '0-0/1', 'access-control-expose-headers': 'content-range' } })
      if (request.method() !== 'GET') { sent.get(page)!.push({ name: `${request.method()} ${table}`, body: request.postDataJSON() }); return json({ id: id(803) }) }
      if (table === 'bakiye_talepleri') return json(url.searchParams.get('durum') === 'neq.bekliyor' ? [{ ...bakiyeTalebi, id: id(804), talep_no: 'BK1000', durum: 'reddedildi', karar_notu: 'Havale ulaşmadı.', karar_tarihi: now }] : [bakiyeTalebi])
      if (table === 'bakiye_hareketleri') return json([{ ...bakiyeHareketi, id: id(811), sira: 2, tur: 'siparis', ana_tutar: -255, hediye_tutar: 0, ana_sonra: 745, aciklama: 'EB-ORNEK-000123' }, bakiyeHareketi])
      if (table === 'bakiye_kampanyalari') return json([bakiyeKampanya])
      return filter([{ musteri_id: id(98), ana_bakiye: balances.get(page) ?? 1000, hediye_bakiye: 100, musteriler: bakiyeMusterisi }])
    }
    if (path.endsWith('/musteriler') && roles.get(page) === 'admin' && url.searchParams.has('musteri_tipi')) return json([bakiyeMusterisi, { ...bakiyeMusterisi, id: id(97), user_id: id(96), ad: 'Çok Uzun Adlı Baharat Kuruyemiş', soyad: 'Gıda Sanayi ve Dış Ticaret Limited Şirketi', musteri_tipi: 'xml_musteri' }])
    if (path.endsWith('/checkout_payment_settings')) return json({ havale_enabled: true, paytr_enabled: true, bank_name: 'Örnek Banka', account_name: 'Örnek Hesap', iban: 'TR330006100519786457841326', account_no: '' })
    if (path.endsWith('/bayiler')) return filter([{ id: id(300), kullanici_id: user.id, bayii_kodu: 'BAY000001', bayi_adi: 'Örnek Bayi', yetkili_kisi: 'Örnek Yetkili', email: 'bayi@example.test', aktif: true }])
    if (path.endsWith('/rpc/bayi_satis_ozeti')) {
      sent.get(page)!.push({ name: 'bayi_satis_ozeti', body: request.postDataJSON() })
      return json({ toplam_tutar: 4200, siparis_sayisi: 3, bu_ay: 1200, satislar: [{ siparis_id: id(301), siparis_no: 'EB-BAYI-000000000301', bayi_id: id(300), bayii_kodu: 'BAY000001', bayi_adi: 'Çok Uzun Adlı Örnek Bayi Gıda Sanayi Ticaret', satis_tarihi: '2026-12-01T10:00:00Z', toplam_tutar: 1200, urun_cesidi: 6 }] })
    }
    if (path.endsWith('/rpc/urun_ziyareti_say')) { sent.get(page)!.push({ name: 'ziyaret', body: request.postDataJSON() }); return json(null) }
    if (path.endsWith('/rpc/onerilen_urunleri_kaydet')) { const body = request.postDataJSON(); sent.get(page)!.push({ name: 'oneri', body }); picks.set(page, body.p_urun_ids); return json(null) }
    if (path.endsWith('/onerilen_urunler')) return json((picks.get(page) || []).map((urun_id, index) => ({ id: id(600 + index), urun_id, goruntuleme_sirasi: index + 1, manuel_secim: true })))
    if (path.endsWith('/dashboard-data')) return json({ data: { stats: { toplamUrun: 6, toplamSiparis: 2, toplamMusteri: 3, toplamGelir: 300, bekleyenSorular: 0, aktifKampanyalar: 1, aktifBayiler: 1, kargoBekleyen: 0, bannerSayisi: 3, onerilenUrunler: 2 },
      enCokSatanlar: [{ urun_adi: 'Kimyon', toplam_satis: 4 }], enCokZiyaretEdilen: [{ urun_adi: 'Sumak', ziyaret_sayisi: 12 }, { urun_adi: 'Zerdeçal Toz', ziyaret_sayisi: 7 }], gunlukSatislar: [], aylikSatislar: [] } })
    if (path.endsWith('/rpc/validate_campaign_code')) {
      const kod = request.postDataJSON().p_kod
      return json(kod.startsWith('GIZLI-') ? [{ kampanya_id: gizli.id, kod, kullanildi: kod === 'GIZLI-ESKI', kampanya_data: gizli }] : [])
    }
    if (path.endsWith('/kampanya_kodlari')) {
      if (request.method() !== 'GET') { sent.get(page)!.push({ name: `${request.method()} kod`, body: request.postDataJSON() }); return json([{ id: id(901) }]) }
      return json([{ id: id(901), kampanya_id: gizli.id, kod: 'GIZLI-ABCDEFGH', kullanildi: false, created_at: now, siparis: null }, { id: id(902), kampanya_id: gizli.id, kod: 'GIZLI-JKLMNPQR', kullanildi: true, created_at: now, siparis: { siparis_no: 'EB-1', odeme_durumu: 'odendi' } }])
    }
    if (path.endsWith('/tarifler')) {
      if (request.method() !== 'GET') { sent.get(page)!.push({ name: `${request.method()} tarifler`, body: request.postDataJSON() || { id: url.searchParams.get('id') } }); return json([{ id: id(900) }]) }
      const tagged = url.searchParams.get('malzemeler')?.match(/[0-9a-f-]{36}/)?.[0]
      return filter(recipes.filter(row => !tagged || row.malzemeler.some(item => item.urunler.includes(tagged))))
    }
    if (path.endsWith('/site_settings')) {
      if (request.method() !== 'GET') { const body = request.postDataJSON(); sent.get(page)!.push({ name: 'site_settings', body }); vitrins.set(page, body.setting_value); return json(null) }
      return filter(vitrins.has(page) ? [{ setting_key: 'vitrin', setting_value: vitrins.get(page) }] : [])
    }
    if (path.endsWith('/urunler')) return filter(products.map(product => ({ ...product, aktif_durum: !offSale.get(page)?.includes(product.id) })))
    if (path.endsWith('/urun_stoklari')) return filter(stocks)
    if (path.endsWith('/urun_gorselleri')) return filter(products.flatMap(product => product.urun_gorselleri))
    if (path.endsWith('/kategoriler')) return filter(categories)
    if (path.endsWith('/kampanyalar')) {
      if (!['GET', 'HEAD'].includes(request.method())) { sent.get(page)!.push({ name: `${request.method()} kampanyalar`, body: [request.postDataJSON()].flat()[0] }); return json({ id: id(6) }) }
      return filter(roles.get(page) === 'admin' ? [campaign, gizli] : [campaign])
    }
    if (path.endsWith('/siparisler')) return filter([sent.get(page)!.some(call => call.name === 'odeme') ? { ...order, payment_method: 'havale', odeme_durumu: 'bekliyor', bank_details: { bank_name: 'Örnek Banka', account_name: 'Örnek Hesap', iban: 'TR330006100519786457841326' } } : order])
    if (path.endsWith('/siparis_urunleri')) return filter([{ id: id(556), siparis_id: order.id, urun_id: id(50), miktar: 2, birim_turu: '250 gr', birim_fiyat: 100, toplam_fiyat: 200 }])
    if (path.startsWith('/rest/v1/')) return json(request.headers().accept?.includes('object') ? null : [])
    return route.abort()
  })
})

async function signIn(page: Page, role = 'musteri') {
  roles.set(page, role)
  const token = [{ alg: 'HS256' }, { sub: user.id, exp: 4102444800, role: 'authenticated' }].map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.') + '.ornek'
  await page.addInitScript(value => { localStorage.setItem('sb-127-auth-token', JSON.stringify(value)) },
    { access_token: token, refresh_token: 'ornek', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user })
}

/** Yatay taşma, motif oranı, yan yana motiflerin görünen büyüklüğü, motifin yazıya binmesi, düğme boyu ve kırık görsel. */
async function audit(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(done => setTimeout(done, 40)) }
    window.scrollTo(0, 0)
    for (const image of document.images) image.loading = 'eager'
  })
  await expect.poll(() => page.evaluate(() => [...document.images].filter(image => !image.complete && image.getClientRects().length).length)).toBe(0)
  const problems = await page.evaluate(() => {
    const out: string[] = [], shown = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' }
    const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth
    if (wide > 0) out.push(`yatay taşma ${wide}px`)
    for (const image of document.images) if (shown(image) && !image.naturalWidth) out.push(`kırık görsel ${image.src}`)
    const motifs = [...document.querySelectorAll<HTMLImageElement>('img.motif')].filter(shown)
    for (const motif of motifs) {
      const ratio = (motif.offsetWidth / motif.offsetHeight) / (motif.naturalWidth / motif.naturalHeight)
      if (Math.abs(ratio - 1) > .03) out.push(`${motif.dataset.motif} oranı bozuk ${ratio.toFixed(2)}`)
    }
    for (const box of document.querySelectorAll('.banner, .sectionTitle h2')) {
      const pair = [...box.querySelectorAll<HTMLImageElement>('img.motif')].filter(shown), text = box.querySelector('h1, span')
      const area = pair.map(motif => Math.sqrt(motif.offsetWidth * motif.offsetHeight))
      if (area.length === 2 && Math.max(...area) / Math.min(...area) > 1.05) out.push(`motif çifti eşit değil ${area.map(Math.round)}`)
      if (!text) continue
      const range = document.createRange(); range.selectNodeContents(text)
      for (const line of range.getClientRects()) for (const motif of pair) {
        const r = motif.getBoundingClientRect(), overlap = Math.min(line.right, r.right) - Math.max(line.left, r.left)
        if (overlap > 2 && Math.min(line.bottom, r.bottom) - Math.max(line.top, r.top) > 2) out.push(`${motif.dataset.motif} yazıya ${Math.round(overlap)}px biniyor: ${text.textContent}`)
      }
    }
    for (const button of document.querySelectorAll<HTMLElement>('button, a.button, a.icon, select')) {
      if (shown(button) && button.offsetHeight < 32) out.push(`küçük düğme ${button.offsetHeight}px: ${button.getAttribute('aria-label') || button.textContent}`)
    }
    for (const el of document.querySelectorAll<HTMLElement>('main h1, main h2, main h3, main .button, main .add')) {
      if (shown(el) && !el.classList.contains('sr-only') && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== 'inline') out.push(`yazı kutusuna sığmıyor: ${el.textContent}`)
    }
    return [...new Set(out)]
  })
  expect(problems, page.url()).toEqual([])
}

const PUBLIC: Array<[string, RegExp]> = [['/', /./], ['/urunler', /ürünler/i], ['/kategori/baharatlar', /Baharatlar/], ['/kategori/kisisel-bakim-ve-kozmetik', /Kişisel/], ['/en-cok-satan', /satan/i], ['/kampanyalar', /Kampanya/],
  ['/tarifler', /Tarif/], ['/tarif/gullu-limonata', /limonata/i], ['/favoriler', /Favori/], ['/sepet', /Sepet/], ['/bize-ulasin', /ulaşın/i], ['/giris', /Giriş/], ['/kayit', /Kayıt/], ['/sifre-sifirla', /şifre/i],
  ['/yasal/gizlilik', /./], ['/olmayan-sayfa', /./], [`/urun/${id(50)}`, /Pul Biber/]]
for (let part = 0; part < 3; part++) test(`açık sayfaların ölçek ve yerleşimi doğrudur (${part + 1}/3)`, async ({ page }) => {
  for (const [path, title] of PUBLIC.filter((_, i) => i % 3 === part)) {
    await page.goto(path)
    await expect(page.locator('main h1').first()).toHaveText(title)
    // Başlık ürünlerden önce gelir; ölçüm içerik yüklenince yapılır.
    await page.waitForLoadState('networkidle')
    await audit(page)
  }
  expect(errors.get(page)).toEqual([])
})

test('karttan sepete ekleme, sayaç, favori ve arama çalışır', async ({ page }) => {
  await page.goto('/urunler')
  const card = page.locator(`[data-product="${id(51)}"]`)
  await card.getByRole('button', { name: 'Zerdeçal Toz sepete ekle' }).click()
  await expect(card.getByText('1 adet')).toBeVisible()
  await card.getByRole('button', { name: 'Zerdeçal Toz artır' }).click()
  await expect(card.getByText('2 adet')).toBeVisible()
  await expect(page.getByRole('banner').getByRole('link', { name: /^Sepet, 2 ürün/ })).toBeVisible()
  await card.getByRole('button', { name: 'Zerdeçal Toz azalt' }).click()
  await card.getByRole('button', { name: 'Zerdeçal Toz azalt' }).click()
  await expect(card.getByRole('button', { name: 'Zerdeçal Toz sepete ekle' })).toBeVisible()

  await card.getByRole('button', { name: /favori/i }).click()
  await page.goto('/favoriler')
  await expect(page.locator('article.product')).toHaveCount(1)
  await page.locator('article.product').getByRole('button', { name: /favori/i }).click()
  await expect(page.locator('article.product')).toHaveCount(0)

  const narrow = page.viewportSize()!.width < 1024
  await page.getByRole('banner').getByRole('button', { name: narrow ? 'Ürün ara' : 'Ara', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Ara' })
  await expect(dialog.getByRole('searchbox')).toBeFocused()
  await dialog.getByRole('searchbox').fill('sumak')
  await expect(dialog.getByRole('link', { name: /Sumak/ })).toBeVisible()
  await expect(dialog.getByRole('link', { name: /Pul Biber/ })).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/urunler\?q=sumak/)
  await expect(page.locator('article.product')).toHaveCount(1)
  await page.getByRole('button', { name: 'Temizle', exact: true }).first().click()
  await expect(page.locator('article.product')).toHaveCount(names.length)
  expect(errors.get(page)).toEqual([])
})

for (const [role, link] of [['musteri', '/hesabim'], ['bayi', '/bayi-panel'], ['xml_musteri', '/xml-siparis'], ['admin', '/admin']] as const) test(`Hesabım menüsü ${role} hesabında simgenin altında açılır`, async ({ page }, testInfo) => {
  await signIn(page, role)
  await page.goto('/favoriler')
  const opener = page.getByRole('banner').getByRole('button', { name: 'Hesabım', exact: true }), menu = page.getByRole('dialog', { name: 'Hesabım', exact: true })
  await opener.click()
  await expect(menu).toBeVisible()
  await menu.evaluate(el => Promise.all(el.getAnimations().map(item => item.finished)))
  await expect(menu.locator(`a[href="${link}"]`)).toBeVisible()
  await expect(menu.getByRole('button', { name: 'Çıkış yap' })).toBeInViewport()
  const header = (await page.getByRole('banner').boundingBox())!, icon = (await opener.boundingBox())!, box = (await menu.boundingBox())!
  expect(Math.abs(box.y - header.y - header.height)).toBeLessThanOrEqual(2)
  expect(box.x).toBeLessThanOrEqual(icon.x)
  expect(box.x + box.width).toBeGreaterThanOrEqual(icon.x + icon.width)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: testInfo.outputPath('hesabim.png') })
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(opener).toBeFocused()
  await opener.click()
  await menu.locator(`a[href="${link}"]`).click()
  await expect(page).toHaveURL(new RegExp(`${link}(/|$)`))
  await expect(page.locator('dialog[open]')).toHaveCount(0)
})

test('menü, kategori ve vitrin geçişleri klavye ve dokunmayla kullanılır', async ({ page }) => {
  await page.goto('/')
  const hero = page.getByRole('region', { name: 'Vitrin' }), first = await hero.getByRole('heading', { level: 2 }).textContent()
  await hero.getByRole('button', { name: /sonraki/i }).click()
  await expect(hero.getByRole('heading', { level: 2 })).not.toHaveText(first!)
  const narrow = page.viewportSize()!.width < 1024
  const opener = page.getByRole('banner').getByRole('button', { name: narrow ? 'Menüyü aç' : 'Kategoriler' })
  await opener.click()
  const dialog = page.getByRole('dialog', { name: narrow ? 'Menü' : 'Kategoriler' })
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
  // Pencere değil açılır menü: header'ın hemen altında durur, düğmeye veya dışarıya dokununca kapanır.
  await opener.click()
  await expect(opener).toHaveAttribute('aria-expanded', 'true')
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(item => item.finished)))
  const header = (await page.getByRole('banner').boundingBox())!, box = (await dialog.boundingBox())!
  expect(Math.abs(box.y - header.y - header.height)).toBeLessThanOrEqual(2)
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height)
  await opener.click()
  await expect(dialog).toBeHidden()
  await opener.click()
  await page.mouse.click(2, header.y + header.height + 40)
  await expect(dialog).toBeHidden()
  await opener.click()
  await dialog.getByRole('link', { name: /^Bitki Çayları/ }).click()
  await expect(page).toHaveURL(/\/kategori\/bitki-caylari/)
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await page.getByRole('contentinfo').getByText('Yasal bilgiler').click()
  await expect(page.getByRole('contentinfo').getByRole('link', { name: /KVKK/ })).toBeVisible()
  await audit(page)
})

test('ürün sayfasında paket, büyük görsel ve sepete ekleme çalışır', async ({ page }) => {
  await page.goto(`/urun/${id(50)}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pul Biber')
  const opener = page.getByRole('button', { name: /büyük aç/ }).first()
  await opener.click()
  const dialog = page.getByRole('dialog', { name: /Pul Biber/i })
  await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 400)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.locator('main').getByRole('button', { name: /Sepete ekle/i }).first().click()
  await expect(page.getByRole('banner').getByRole('link', { name: /^Sepet, 1 ürün/ })).toBeVisible()
  await page.goto('/sepet')
  await expect(page.getByRole('link', { name: 'Pul Biber' }).first()).toBeVisible()
  await audit(page)
  expect(errors.get(page)).toEqual([])
})

test('hesap ve girişli sepet doğru yerleşimle açılır', async ({ page }) => {
  await signIn(page)
  await page.goto('/hesabim')
  await expect(page.getByText('EB-ORNEK-000123')).toBeVisible()
  await audit(page)
  await page.getByText('İade / iptal başvurusu').click()
  await expect(page.getByLabel('Siparişinizle ilgili talebiniz')).toBeVisible()
  await page.goto('/urunler')
  await page.locator(`[data-product="${id(55)}"]`).getByRole('button', { name: 'Sumak sepete ekle' }).click()
  await expect(page.locator(`[data-product="${id(55)}"]`).getByText('1 adet')).toBeVisible()
  await page.goto('/sepet')
  await expect(page.getByRole('heading', { name: 'Sipariş özeti' })).toBeVisible()
  await page.getByRole('button', { name: 'Sumak artır' }).or(page.getByRole('group', { name: 'Sumak miktarı' }).getByRole('button').last()).first().click()
  await expect(page.getByRole('banner').getByRole('link', { name: /^Sepet, 2 ürün/ })).toBeVisible()
  await audit(page)
  expect(errors.get(page)).toEqual([])
})

test('kampanya sepette yalnız kapsamındaki ürüne uygulanır, koşul bozulunca kod gönderilmez', async ({ page }, testInfo) => {
  await signIn(page)
  await page.goto('/urunler')
  // Zerdeçal alt kategoriden (Toz Baharatlar) kampanyaya girer, Sumak bu örnekte çay kategorisindedir.
  for (const [n, name] of [[51, 'Zerdeçal Toz'], [55, 'Sumak']] as const) {
    await page.locator(`[data-product="${id(n)}"]`).getByRole('button', { name: `${name} sepete ekle` }).click()
    await expect(page.locator(`[data-product="${id(n)}"]`).getByText('1 adet')).toBeVisible()
  }
  await page.goto('/sepet')
  await page.getByRole('button', { name: /Örnek kampanya/ }).click()
  await expect(page.getByText(/DENEME10 uygulandı: −₺10,10/)).toBeVisible()
  await audit(page)
  await page.locator('.summary').screenshot({ path: testInfo.outputPath('kampanya-sepet.png') })
  await page.getByRole('group', { name: 'Zerdeçal Toz miktarı' }).getByRole('button', { name: 'Miktarı artır' }).click()
  await expect(page.getByText(/DENEME10 uygulandı: −₺20,20/)).toBeVisible()
  const pay = () => page.getByRole('button', { name: /incele|devam|sipariş/i }).last().click()
  await pay()
  await expect.poll(() => sent.get(page)!.filter(call => call.name === 'odeme').at(-1)?.body.kampanyaKodu).toBe('DENEME10')
  await page.locator('.cartLine', { hasText: 'Zerdeçal' }).getByRole('button', { name: 'Sepetten çıkar' }).click()
  await expect(page.getByText(/DENEME10 sepetinizin son hâlinde geçerli değil/)).toBeVisible()
  await expect(page.getByText('Kampanya indirimi')).toHaveCount(0)
  await pay()
  await expect.poll(() => sent.get(page)!.filter(call => call.name === 'odeme').at(-1)?.body.kampanyaKodu).toBe(null)
  await page.getByRole('button', { name: 'Kampanyayı kaldır' }).click()
  await expect(page.getByRole('button', { name: /Örnek kampanya/ })).toBeDisabled()
  await expect(page.getByText('Sepette uygun ürün yok')).toBeVisible()
  await audit(page)
  expect(errors.get(page)).toEqual([])
})

test('tek kullanımlık kod sepette uygulanır, kullanılmış kod reddedilir, sipariş girilen kodu taşır', async ({ page }) => {
  await signIn(page)
  await page.goto('/urunler')
  await page.locator(`[data-product="${id(55)}"]`).getByRole('button', { name: 'Sumak sepete ekle' }).click()
  await expect(page.locator(`[data-product="${id(55)}"]`).getByText('1 adet')).toBeVisible()
  await page.goto('/sepet')
  await expect(page.getByText('Gizli kampanya')).toHaveCount(0)
  const code = async (value: string) => { await page.getByRole('button', { name: 'Kod gir' }).click(); await page.getByLabel('Kampanya kodu').fill(value); await page.getByRole('button', { name: 'Uygula' }).click() }
  const pay = () => page.getByRole('button', { name: /incele|devam|sipariş/i }).last().click()
  const last = () => sent.get(page)!.filter(call => call.name === 'odeme').at(-1)?.body.kampanyaKodu
  await code('gizli-eski')
  await expect(page.getByText(/daha önce kullanılmış/)).toBeVisible()
  await code('gizli-abc')
  await expect(page.getByText(/GIZLI-ABC uygulandı/)).toBeVisible()
  await audit(page)
  await pay()
  await expect.poll(last).toBe('GIZLI-ABC')
  await page.getByRole('button', { name: 'Kampanyayı kaldır' }).click()
  await code('gizli-yaris')
  await expect(page.getByText(/GIZLI-YARIS uygulandı/)).toBeVisible()
  await pay()
  await expect.poll(last).toBe('GIZLI-YARIS')
  await expect(page.getByText(/GIZLI-YARIS uygulandı/)).toHaveCount(0)
  expect(errors.get(page)!.filter(text => !text.includes('409'))).toEqual([])
})

test('yönetici gizli kampanya açar ve tek kullanımlık kod üretir', async ({ page }, testInfo) => {
  await signIn(page, 'admin')
  await page.goto('/admin/kampanyalar')
  await expect(page.getByText('Tek kullanımlık kodla', { exact: true })).toBeVisible()
  await audit(page)
  await page.getByRole('button', { name: /Yeni Kampanya/i }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type="text"]').nth(0).fill('OZEL')
  await dialog.locator('input[type="text"]').nth(1).fill('Özel')
  await dialog.locator('input[type="number"]').first().fill('15')
  await dialog.getByLabel('Kampanya nasıl kullanılır?').selectOption('kod')
  await dialog.getByRole('button', { name: /İleri/ }).click()
  await dialog.locator('input[type="date"]').nth(0).fill('2027-01-05')
  await dialog.locator('input[type="date"]').nth(1).fill('2027-01-10')
  await dialog.getByRole('button', { name: /İleri/ }).click()
  await expect(dialog.getByText('Ana Sayfada Göster')).toHaveCount(0)
  await dialog.getByRole('button', { name: /Oluştur/ }).click()
  await expect.poll(() => sent.get(page)!.find(call => call.name === 'POST kampanyalar')?.body).toMatchObject({ kod: 'OZEL', tek_kullanimlik: true, anasayfada_goster: false })
  await page.getByRole('button', { name: 'Tek kullanımlık kodlar' }).click()
  await expect(page.getByText('1 kullanılabilir, 1 kullanılmış')).toBeVisible()
  await expect(page.getByRole('button', { name: 'GIZLI-JKLMNPQR kodunu sil' })).toHaveCount(0)
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('kodlar.png'), fullPage: true })
  await page.getByLabel('Adet').fill('3')
  await page.getByRole('button', { name: 'Kod üret' }).click()
  await expect.poll(() => sent.get(page)!.find(call => call.name === 'POST kod')?.body.length).toBe(3)
  const codes = sent.get(page)!.find(call => call.name === 'POST kod')!.body.map((row: { kod: string }) => row.kod)
  expect(new Set(codes).size).toBe(3)
  for (const code of codes) expect(code).toMatch(/^GIZLI-[A-HJ-NP-Z2-9]{8}$/)
  expect(errors.get(page)).toEqual([])
})

test('yönetici önerilen ürünleri seçer, sıralar; ana sayfadaki raf bu sırayı kullanır', async ({ page }, testInfo) => {
  await signIn(page, 'admin')
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: /En Çok Ziyaret Edilen/ })).toBeVisible()
  await expect(page.locator('main a[href="/admin/vitrin"]')).toHaveCount(1)
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('panel.png'), fullPage: true })
  await page.locator('main a[href="/admin/onerilen-urunler"]').click()
  await expect(page.getByText(/Henüz ürün seçilmedi/)).toBeVisible()
  const last = () => sent.get(page)!.filter(call => call.name === 'oneri').at(-1)?.body.p_urun_ids
  for (const name of ['Sumak', 'Zerdeçal']) {
    await page.getByLabel('Ürün ara').fill(name)
    await page.locator('main li button').filter({ hasText: name }).first().click()
    await expect(page.locator('main ol li').filter({ hasText: name })).toBeVisible()
  }
  expect(last()).toEqual([id(55), id(51)])
  await page.getByRole('button', { name: /Zerdeçal.* yukarı taşı/ }).click()
  await expect.poll(last).toEqual([id(51), id(55)])
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('onerilen.png'), fullPage: true })
  await page.goto('/')
  const shelf = page.locator('section[aria-labelledby="one-cikanlar"] [data-product]')
  await expect(shelf.nth(0)).toHaveAttribute('data-product', id(51))
  await expect(shelf.nth(1)).toHaveAttribute('data-product', id(55))
  await expect(shelf).toHaveCount(4)
  await page.goto('/admin/onerilen-urunler')
  await page.getByRole('button', { name: /Zerdeçal.* listeden çıkar/ }).click()
  await expect.poll(last).toEqual([id(55)])
  expect(errors.get(page)).toEqual([])
})

test('bayi satışları paneli süzülür, ayarlarda yalnız kullanılan alanlar kalır', async ({ page }, testInfo) => {
  await signIn(page, 'admin')
  await page.goto('/admin/bayi-satislari')
  await expect(page.getByText('EB-BAYI-000000000301')).toBeVisible()
  await page.getByLabel('Son gün (dahil)').fill('2026-12-31')
  await expect.poll(() => sent.get(page)!.filter(call => call.name === 'bayi_satis_ozeti').at(-1)?.body).toMatchObject({ p_bitis: '2026-12-31', p_bayi_id: null })
  await expect(page.getByText('EB-BAYI-000000000301')).toBeVisible()
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('bayi-satislari.png'), fullPage: true })
  await page.goto('/admin/ayarlar')
  await expect(page.getByLabel('Site adı')).toBeVisible()
  await expect(page.getByLabel('Footer açıklaması')).toHaveCount(0)
  await page.getByLabel('Site adı').fill('Efsane')
  await page.getByRole('button', { name: 'Site Bilgilerini Kaydet' }).click()
  await expect.poll(() => sent.get(page)!.find(call => call.name === 'site_settings')?.body.setting_value).toEqual({ siteName: 'Efsane' })
  expect(errors.get(page)).toEqual([])
})

test('ürün ziyareti kişi bilgisi olmadan bir kez sayılır, yönetici sayılmaz', async ({ page }) => {
  const visits = () => sent.get(page)!.filter(call => call.name === 'ziyaret').map(call => call.body)
  await page.goto(`/urun/${id(55)}`)
  await expect.poll(visits).toEqual([{ p_urun_id: id(55) }])
  await signIn(page, 'admin')
  await page.goto(`/urun/${id(51)}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Zerdeçal')
  await page.waitForLoadState('networkidle')
  expect(visits()).toHaveLength(1)
})

test('yönetici kampanyası son günün sonuna kadar kaydedilir ve kapsam seçimi ister', async ({ page }) => {
  await signIn(page, 'admin')
  await page.goto('/admin/kampanyalar')
  await page.getByRole('button', { name: /Yeni Kampanya/i }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type="text"]').nth(0).fill('YAZ')
  await dialog.locator('input[type="text"]').nth(1).fill('Yaz kampanyası')
  await dialog.locator('input[type="number"]').first().fill('15')
  await dialog.getByRole('button', { name: /İleri/ }).click()
  await dialog.locator('input[type="date"]').nth(0).fill('2027-01-05')
  await dialog.locator('input[type="date"]').nth(1).fill('2027-01-10')
  const scope = dialog.locator('select').filter({ hasText: 'Seçili Ürünler' })
  await scope.selectOption('secili_urunler')
  await dialog.getByRole('button', { name: /İleri/ }).click()
  await dialog.getByRole('button', { name: /Kaydet|Oluştur/ }).click()
  await expect(page.getByText('Kampanyanın geçerli olacağı kategoriyi, markayı veya ürünleri seçin')).toBeVisible()
  expect(sent.get(page)!.filter(call => call.name === 'POST kampanyalar')).toHaveLength(0)
  await scope.selectOption('tum_urunler')
  await dialog.getByRole('button', { name: /İleri/ }).click()
  await dialog.getByRole('button', { name: /Kaydet|Oluştur/ }).click()
  await expect.poll(() => sent.get(page)!.find(call => call.name === 'POST kampanyalar')?.body).toMatchObject({ kod: 'YAZ', baslangic_tarihi: '2027-01-05T00:00:00+03:00', bitis_tarihi: '2027-01-10T23:59:59+03:00' })
  expect(errors.get(page)).toEqual([])
})

test('havale siparişi önce inceleme ve onay ister, sonra sonuç sayfasını açar', async ({ page }, testInfo) => {
  await signIn(page)
  await page.goto('/urunler')
  await page.locator(`[data-product="${id(55)}"]`).getByRole('button', { name: 'Sumak sepete ekle' }).click()
  await expect(page.locator(`[data-product="${id(55)}"]`).getByText('1 adet')).toBeVisible()
  await page.goto('/sepet')
  await page.getByRole('radio', { name: /Havale/ }).check()
  await page.getByRole('button', { name: 'Sipariş bilgilerini incele' }).click()
  const review = page.getByRole('region', { name: 'Sipariş ön bilgilendirmesi' })
  await expect(review).toContainText('₺255,00')
  const submit = page.getByRole('button', { name: 'Havale ile sipariş oluştur' })
  await expect(submit).toBeDisabled()
  await review.locator('summary').filter({ hasText: 'Mesafeli Satış Sözleşmesi' }).click()
  await expect(review.getByText('Örnek sözleşme metni.')).toBeVisible()
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('siparis-inceleme.png'), fullPage: true })
  await review.getByRole('checkbox').check()
  await submit.click()
  await expect(page).toHaveURL(/odeme-basarili\?order_id=/)
  await expect(page.getByText('EB-ORNEK-000123').first()).toBeVisible()
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('sonuc.png'), fullPage: true })
  // Tarayıcı sunucuya tutar veya fiyat göndermez.
  for (const { body } of sent.get(page)!) expect(Object.keys(body).filter(key => /tutar|fiyat|total|price|amount/i.test(key))).toEqual([])
  expect(errors.get(page)).toEqual([])
})

test('XML siparişi eksik bilgiyle gönderilmez, tamamlanınca gönderilir', async ({ page }) => {
  await signIn(page, 'xml_musteri')
  await page.goto('/xml-siparis')
  await page.getByRole('searchbox', { name: 'Ürün ara' }).last().fill('sumak')
  await page.locator('.hit').click()
  await page.getByRole('button', { name: 'Ekle', exact: true }).click()
  await expect(page.locator('.xmlLine')).toHaveCount(1)
  const submit = page.getByRole('button', { name: 'Siparişi gönder' })
  await expect(submit).toBeDisabled()
  await page.getByRole('radio', { name: /Trendyol/ }).check()
  await page.getByRole('radio', { name: 'Aras Kargo' }).check()
  await expect(submit).toBeDisabled()
  await page.getByLabel('Barkod').fill('ORNEK123')
  await audit(page)
  await submit.click()
  await expect(page).toHaveURL(/xml-siparislerim/)
  await expect(page.getByRole('heading', { level: 1, name: 'XML siparişlerim' })).toBeVisible()
  await audit(page)
  expect(errors.get(page)).toEqual([])
})

test('bayi sayfaları doğru yerleşimle açılır', async ({ page }) => {
  await signIn(page, 'bayi')
  await page.goto('/bayi-panel')
  await expect(page.getByRole('heading', { level: 1, name: 'Örnek Bayi' })).toBeVisible()
  await audit(page)
  await page.locator('.tile').filter({ hasText: 'Satış özeti' }).click()
  await expect(page.getByRole('cell', { name: /1\.200,00/ })).toBeVisible()
  await audit(page)
  expect(errors.get(page)).toEqual([])
})

test('yönetim menüsü ve ekranları her genişlikte kullanılır', async ({ page }) => {
  await signIn(page, 'admin')
  await page.goto('/admin/kategoriler')
  const menu = page.locator('#admin-sidebar'), narrow = page.viewportSize()!.width < 1024
  for (const [link, title] of [['Markalar', /Marka/], ['Siparişler', /Sipariş/], ['Kampanyalar', /Kampanya/], ['Sorular', /Soru/], ['Kargo', /Kargo/], ['Site Ayarları', /Ayarlar/]] as const) {
    if (narrow) await page.getByRole('button', { name: 'Yönetim menüsünü aç' }).click()
    await menu.getByRole('link', { name: link, exact: true }).click()
    await expect(page.locator('main h1')).toHaveText(title)
    if (narrow) await expect(menu).not.toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), link).toBeLessThanOrEqual(0)
  }
  expect(errors.get(page)).toEqual([])
})

test('müşteri bakiyesini görür ve havale talebi gönderir', async ({ page }, testInfo) => {
  balances.set(page, 1000)
  await signIn(page, 'xml_musteri')
  await page.goto('/bakiyem')
  await expect(page.getByRole('heading', { level: 1, name: 'Bakiyem' })).toBeVisible()
  await expect(page.locator('.balance')).toContainText('₺1.100,00')
  await expect(page.locator('.bank')).toContainText('BK1001')
  await expect(page.getByText('Sipariş ödemesi')).toBeVisible()
  await page.getByLabel('Yüklemek istediğiniz tutar (TL)').fill('1.500')
  await expect(page.getByText(/bakiyenize geçecek/)).toContainText('₺1.600,00')
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('bakiyem.png'), fullPage: true })
  await page.getByRole('button', { name: 'Yükleme talebi gönder' }).click()
  await expect(page.getByText('BK1002 numaralı talebiniz alındı')).toBeVisible()
  const { body } = sent.get(page)!.find(call => call.name === 'bakiye')!
  expect(Object.keys(body).sort()).toEqual(['action', 'anahtar', 'tutar'])
  expect(body.tutar).toBe(1500)
  expect(errors.get(page)).toEqual([])
})

test('bayi sepette bakiyesiyle öder; yetmezse yüklemeye yönlenir', async ({ page }) => {
  balances.set(page, 1000)
  await signIn(page, 'bayi')
  await page.goto('/urunler')
  await page.locator(`[data-product="${id(55)}"]`).getByRole('button', { name: 'Sumak sepete ekle' }).click()
  await expect(page.locator(`[data-product="${id(55)}"]`).getByText('1 adet')).toBeVisible()
  await page.goto('/sepet')
  await page.getByRole('radio', { name: /Bakiyemden öde/ }).check()
  await page.getByRole('button', { name: 'Sipariş bilgilerini incele' }).click()
  await page.getByRole('region', { name: 'Sipariş ön bilgilendirmesi' }).getByRole('checkbox').check()
  await audit(page)
  await page.getByRole('button', { name: 'Bakiyemden öde ve siparişi ver' }).click()
  await expect(page).toHaveURL(/odeme-basarili\?order_id=/)
  const calls = sent.get(page)!.filter(call => call.name === 'odeme')
  expect(calls.map(call => call.body.paymentMethod)).toEqual(['bakiye', 'bakiye'])
  for (const { body } of calls) expect(Object.keys(body).filter(key => /tutar|fiyat|total|price|amount|bakiye/i.test(key))).toEqual([])

  balances.set(page, -95)
  await page.goto('/urunler')
  await page.locator(`[data-product="${id(55)}"]`).getByRole('button', { name: 'Sumak sepete ekle' }).click()
  await expect(page.locator(`[data-product="${id(55)}"]`).getByText('1 adet')).toBeVisible()
  await page.goto('/sepet')
  await page.getByRole('radio', { name: /Bakiyemden öde/ }).check()
  await expect(page.getByRole('link', { name: 'Bakiye yükle' })).toHaveAttribute('href', '/bakiyem')
  await expect(page.getByRole('button', { name: 'Sipariş bilgilerini incele' })).toBeDisabled()
  await audit(page)
  expect(errors.get(page)).toEqual([])
})

test('XML siparişi bakiyeden ödenebilir, dekont istenmez', async ({ page }) => {
  balances.set(page, 1000)
  await signIn(page, 'xml_musteri')
  await page.goto('/xml-siparis')
  await page.getByRole('searchbox', { name: 'Ürün ara' }).last().fill('sumak')
  await page.locator('.hit').click()
  await page.getByRole('button', { name: 'Ekle', exact: true }).click()
  await page.getByRole('radio', { name: /Trendyol/ }).check()
  await page.getByRole('radio', { name: 'Aras Kargo' }).check()
  await page.getByLabel('Barkod').fill('ORNEK123')
  await page.getByRole('radio', { name: /Bakiyemden öde/ }).check()
  await expect(page.getByText('Müşteri adı (isteğe bağlı)')).toBeVisible()
  await audit(page)
  await page.getByRole('button', { name: 'Siparişi gönder' }).click()
  await expect(page).toHaveURL(/xml-siparislerim/)
  const { body } = sent.get(page)!.find(call => call.name === 'create')!
  expect(body.paymentMethod).toBe('bakiye')
  expect(body.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  expect(errors.get(page)).toEqual([])
})

test('yönetici Bakiye sekmesinde talebi onaylar, elle yükler, kampanya açar ve hareketi geri alır', async ({ page }, testInfo) => {
  await signIn(page, 'admin')
  const shot = (name: string) => page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true })
  const dialog = page.getByRole('dialog').filter({ has: page.locator('form') })
  const fits = async () => expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  const call = (name: string) => sent.get(page)!.find(entry => entry.name === name)!.body
  await page.goto('/admin/bakiye')
  await expect(page.getByRole('heading', { name: 'Örnek Bayi' })).toBeVisible()
  await expect(page.locator('#admin-sidebar').getByLabel('1 bekleyen talep')).toHaveText('1')
  await audit(page)
  await shot('talepler')
  await page.getByRole('button', { name: 'Onayla', exact: true }).click()
  await dialog.getByLabel(/Banka hesabınıza gelen tutar/).fill('1.200')
  await expect(dialog.getByRole('status')).toContainText('₺1.300,00')
  await fits()
  await dialog.getByRole('button', { name: 'Para geldi, bakiyeye ekle' }).click()
  await expect(dialog).toBeHidden()
  expect(call('bakiye_talep_karar')).toEqual({ p_talep_id: id(801), p_onay: true, p_tutar: 1200, p_not: null })

  await page.getByRole('button', { name: 'Müşteri bakiyeleri' }).click()
  await audit(page)
  await shot('musteriler')
  await page.getByRole('button', { name: 'Bakiye işlemi' }).first().click()
  await dialog.getByLabel('Tutar (TL)').fill('1.000')
  await dialog.getByLabel(/^Açıklama/).fill('Elden alındı')
  await expect(dialog.getByRole('status')).toContainText('₺2.200,00')
  await fits()
  await page.screenshot({ path: testInfo.outputPath('islem.png') })
  await dialog.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(dialog).toBeHidden()
  expect(call('bakiye_elle_islem')).toMatchObject({ p_musteri_id: id(98), p_islem: 'yukle', p_tutar: 1000, p_kampanya_uygula: true })

  await page.getByRole('button', { name: 'Kampanyalar', exact: true }).click()
  await audit(page)
  await shot('kampanyalar')
  await page.getByRole('button', { name: 'Yeni kampanya' }).click()
  await dialog.getByLabel('Kampanya adı').fill('Büyük yükleme')
  await dialog.getByLabel('En az yükleme tutarı (TL)').fill('5.000')
  await dialog.getByLabel('Hediye türü').selectOption('yuzde')
  await dialog.getByLabel('Hediye yüzdesi').fill('12,5')
  await expect(dialog.getByRole('status')).toContainText('₺5.625')
  await fits()
  await dialog.getByRole('button', { name: 'Kampanyayı başlat' }).click()
  await expect(dialog).toBeHidden()
  expect(call('POST bakiye_kampanyalari')).toMatchObject({ ad: 'Büyük yükleme', alt_tutar: 5000, hediye_turu: 'yuzde', hediye_degeri: 12.5, hedef: 'hepsi', bitis: null })

  await page.getByRole('button', { name: 'Hareketler', exact: true }).click()
  await audit(page)
  await shot('hareketler')
  await expect(page.getByRole('button', { name: 'Geri al' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Geri al' }).click()
  await dialog.getByLabel(/Neden geri/).fill('Yanlış müşteri')
  await fits()
  await dialog.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect(dialog).toBeHidden()
  expect(call('bakiye_geri_al')).toEqual({ p_hareket_id: id(810), p_aciklama: 'Yanlış müşteri' })
  expect(errors.get(page)).toEqual([])
})

test('tarifte her malzeme ölçülüdür, ürün listeden seçilip sepete eklenir', async ({ page }, testInfo) => {
  await page.goto('/tarifler')
  await expect(page.locator('a.recipe')).toHaveCount(2)
  await page.getByRole('button', { name: 'İçecek' }).click()
  await expect(page.locator('a.recipe')).toHaveCount(1)
  await page.getByRole('button', { name: 'Tümü' }).click()
  await page.getByRole('searchbox', { name: 'Tarif ara' }).fill('KISIR')
  await expect(page.locator('a.recipe')).toHaveCount(1)
  await page.getByRole('searchbox', { name: 'Tarif ara' }).fill('')
  await page.getByRole('link', { name: /Güllü limonata/ }).click()
  await expect(page).toHaveTitle('Güllü limonata Tarifi | Efsane Baharat')
  const rows = page.locator('.ingredients li')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText('6 adet yenilebilir kuru gül goncası')
  await expect(rows.nth(0).getByRole('link', { name: 'Gonca Gül' })).toBeVisible()
  await expect(rows.nth(2).getByRole('button')).toHaveCount(0)
  const select = rows.nth(1).getByRole('combobox')
  await expect(select.locator('option')).toHaveCount(4)
  await expect(rows.nth(1).getByRole('button')).toContainText('₺100,00')
  await select.selectOption({ label: 'Sumak' })
  await expect(rows.nth(1).getByRole('button')).toContainText('₺105,00')
  await rows.nth(1).getByRole('button', { name: /Sumak .* sepete ekle/ }).click()
  await expect(page.getByRole('banner').getByRole('link', { name: /^Sepet, 1 ürün/ })).toBeVisible()
  expect(await page.locator('script[type="application/ld+json"]').evaluateAll(list => list.filter(el => el.textContent!.includes('"Recipe"')).length)).toBe(1)
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('tarif.png'), fullPage: true })
  await page.goto('/tarif/olmayan')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,follow')
  await page.goto(`/urun/${id(55)}`)
  await expect(page.locator('.productRecipes').getByRole('link', { name: 'Güllü limonata' })).toBeVisible()
  expect(errors.get(page)).toEqual([])
})

test('yönetici tarifi düzenler, ürün etiketini değiştirir ve ölçüsüz tarifi yayınlayamaz', async ({ page }, testInfo) => {
  await signIn(page, 'admin')
  const call = (name: string) => sent.get(page)!.find(entry => entry.name === name)?.body as any
  await page.goto('/admin/tarifler')
  await expect(page.getByText('3 tarif · 2 yayında')).toBeVisible()
  await audit(page)
  await page.getByRole('button', { name: 'Güllü limonata düzenle' }).click()
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('duzenle.png'), fullPage: true })
  await page.getByRole('button', { name: /Sumak.* ilk sıraya al/ }).click()
  await page.getByRole('button', { name: /Uzun İsimli.* etiketini kaldır/i }).click()
  await page.getByRole('searchbox', { name: /pul biber için ürün ara/ }).fill('zerdeçal')
  await page.getByRole('button', { name: 'Zerdeçal Toz', exact: true }).click()
  await page.getByLabel('1. malzeme ölçüsü').fill('')
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('yenilebilir kuru gül goncası')
  expect(call('PATCH tarifler')).toBeUndefined()
  await page.getByLabel('1. malzeme ölçüsü').fill('8 adet')
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tarifler', level: 1 })).toBeVisible()
  const saved = call('PATCH tarifler')
  expect(saved.malzemeler[0]).toEqual({ olcu: '8 adet', ad: 'yenilebilir kuru gül goncası', urunler: [id(53)] })
  expect(saved.malzemeler[1].urunler).toEqual([id(55), id(50), id(51)])
  expect(saved.adimlar).toEqual(recipe.adimlar)

  await page.getByRole('button', { name: 'Yeni tarif' }).click()
  await page.getByLabel('Tarif adı', { exact: true }).fill('Şipşak Çorba')
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Tarifler', level: 1 })).toBeVisible()
  expect(call('POST tarifler')).toMatchObject({ ad: 'Şipşak Çorba', slug: 'sipsak-corba', durum: 'taslak', malzemeler: [] })
  page.once('dialog', dialog => { void dialog.accept() })
  await page.getByRole('button', { name: 'Taslak tarif sil' }).click()
  await expect.poll(() => call('DELETE tarifler')).toBeTruthy()
  expect(errors.get(page)).toEqual([])
})

test('yönetici ana sayfa banner\'ına ürün ekler, sıralar ve gizler', async ({ page }, testInfo) => {
  await signIn(page, 'admin')
  await page.goto('/admin/vitrin')
  const rows = page.locator('main li')
  await expect(rows).toHaveCount(3)
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('liste.png'), fullPage: true })
  await page.getByRole('button', { name: 'Yeni banner' }).click()
  await page.getByRole('button', { name: 'Kaydet ve yayınla' }).click()
  await expect(page.getByRole('alert')).toContainText('Bir ürün seçin')
  expect(sent.get(page)!.some(call => call.name === 'site_settings')).toBe(false)
  await page.getByRole('searchbox', { name: 'Ürün ara' }).fill('sumak')
  await page.getByRole('button', { name: 'Sumak', exact: true }).click()
  await expect(page.getByLabel('Başlık, ikinci satır')).toHaveValue('Sumak')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByLabel(/Fotoğrafın büyüklüğü/).fill('130')
  await page.getByLabel('Başlık, ilk satır').fill('Salatanın en ekşi')
  await page.getByLabel('Düğme nereye gitsin').selectOption({ label: 'Baharatlar' })
  await audit(page)
  await page.screenshot({ path: testInfo.outputPath('duzenle.png'), fullPage: true })
  await page.getByRole('button', { name: 'Kaydet ve yayınla' }).click()
  await expect(rows).toHaveCount(4)
  await page.getByRole('button', { name: 'Sumak yukarı taşı' }).click()
  await expect(rows.nth(2)).toContainText('Sumak')
  for (const name of ['Pul Biber', 'Zerdeçal']) {
    await page.getByRole('button', { name: `${name} gizle` }).click()
    await expect(page.getByRole('button', { name: `${name} göster` })).toBeVisible()
  }
  await page.reload()
  await expect(rows.nth(2)).toContainText('Sumak')

  await page.goto('/')
  const hero = page.getByRole('region', { name: 'Vitrin' })
  await expect(hero.getByRole('heading', { level: 2 })).toHaveText('Salatanın en ekşiSumak')
  await expect(hero.getByRole('link', { name: 'Ürünü incele' })).toHaveAttribute('href', '/kategori/baharatlar')
  await expect(hero.getByRole('link', { name: 'Sumak', exact: true })).toHaveAttribute('href', `/urun/sumak-${id(55)}`)
  expect(await hero.locator('picture img').evaluate(image => getComputedStyle(image).scale)).toBe('1.3')
  await audit(page)
  await hero.screenshot({ path: testInfo.outputPath('ana-sayfa.png') })
  await hero.getByRole('button', { name: /sonraki/i }).click()
  await expect(hero.getByRole('link', { name: 'Gonca Gül' })).toBeVisible()

  offSale.set(page, [id(55)])
  await page.reload()
  await expect(hero.getByRole('link', { name: 'Gonca Gül' })).toBeVisible()
  await expect(hero.getByRole('button', { name: /sonraki/i })).toHaveCount(0)
  await page.goto('/admin/vitrin')
  await expect(rows.nth(2)).toContainText('Ürün satışta değil')
  expect(errors.get(page)).toEqual([])
})

test('yönetici ürün düzenlerken stok kutuları üst üste binmez', async ({ page }, testInfo) => {
  await signIn(page, 'admin')
  await page.goto('/admin/urunler')
  await page.getByRole('button', { name: /düzenle/i }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('1. seçenek müşteri grubu')).toBeVisible()
  const row = dialog.getByLabel('1. seçenek müşteri grubu').locator('xpath=ancestor::div[contains(@class,"grid")][1]')
  const problems = await row.evaluate(el => {
    const bounds = el.getBoundingClientRect(), found: string[] = []
    const boxes = [...el.querySelectorAll('input,select,button')].map(node => ({ name: node.getAttribute('aria-label') || node.parentElement!.textContent, r: node.getBoundingClientRect() }))
    boxes.forEach((a, i) => {
      if (a.r.right > bounds.right + 1 || a.r.left < bounds.left - 1) found.push(`${a.name} taşıyor`)
      boxes.slice(i + 1).forEach(b => { if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) found.push(`${a.name} / ${b.name}`) })
    })
    return found
  })
  expect(problems).toEqual([])
  await row.scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('stok.png') })
  expect(errors.get(page)).toEqual([])
})
