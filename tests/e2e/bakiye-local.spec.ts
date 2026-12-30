import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getLocalSupabaseCredentials } from '../../scripts/local-supabase-credentials.mjs'

const { url, anonKey, serviceRoleKey } = getLocalSupabaseCredentials()
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient(url, serviceRoleKey, options)
const urunId = '20000000-0000-4000-8000-000000000001'
const password = `Local!${crypto.randomUUID()}`
type Result<T> = { data: T; error: { message: string } | null }
function ok<T>(result: Result<T>): NonNullable<T> { if (result.error) throw new Error(result.error.message); return result.data as NonNullable<T> }
const basarili = (results: Array<{ data: any; error: unknown }>) => results.filter(result => !result.error && !result.data?.error)

async function hesapAc(ad: string, tip: 'bayi' | 'xml_musteri' | 'musteri') {
  const email = `bakiye-${crypto.randomUUID()}@example.test`
  const user = ok(await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { ad, soyad: 'Yerel', basvuru_tipi: 'musteri' } })).user!
  const profil = ok(await service.from('musteriler').update({ musteri_tipi: tip, aktif_durum: true, adres: 'Yalnız izole test teslimat adresi', telefon: '05550000001' }).eq('user_id', user.id).select('id').single())
  const client = createClient(url, anonKey, options)
  ok(await client.auth.signInWithPassword({ email, password }))
  return { email, userId: user.id, musteriId: profil.id as string, client }
}
const bakiye = async (musteriId: string) => { const row = ok(await service.from('bakiye_hesaplari').select('ana_bakiye, hediye_bakiye').eq('musteri_id', musteriId).single()); return [Number(row.ana_bakiye), Number(row.hediye_bakiye)] }
const elle = (admin: SupabaseClient, musteriId: string, tutar: number, anahtar: string = crypto.randomUUID()) => admin.rpc('bakiye_elle_islem', { p_musteri_id: musteriId, p_islem: 'yukle', p_tutar: tutar, p_aciklama: 'İzole test yüklemesi', p_anahtar: anahtar, p_kampanya_uygula: false })

async function girisYap(page: Page, email: string) {
  await page.goto('/giris')
  await page.getByLabel('E-posta').fill(email)
  await page.getByLabel('Şifre', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click()
  await expect(page).not.toHaveURL(/giris/, { timeout: 20_000 })
}

test('talep, onay, hediye, siparişte kullanım, iptalde dönüş ve eşzamanlı istekler gerçek yerel veritabanında doğrudur', async ({ page, browser }) => {
  const eskiAyar = ok(await service.from('commerce_configuration').select('*').single())
  const eskiOdeme = ok(await service.from('checkout_payment_settings').select('*').single())
  const stokId = crypto.randomUUID()
  const kisiler: string[] = []
  const testMusterileri = new Set<string>()
  try {
    const [bayi, xml, admin] = await Promise.all([hesapAc('Bayi', 'bayi'), hesapAc('Xml', 'xml_musteri'), hesapAc('Yönetici', 'musteri')])
    kisiler.push(bayi.userId, xml.userId, admin.userId)
    testMusterileri.add(bayi.musteriId)
    ok(await service.from('admin_users').insert({ user_id: admin.userId }).select())
    ok(await service.from('bayiler').insert({ bayii_kodu: `T${Date.now()}`, bayi_adi: 'İzole Test Bayisi', yetkili_kisi: 'Yerel', email: bayi.email, telefon: '05550000001', aktif: true, kullanici_id: bayi.userId }).select())
    // Varsayılan 2. liste yerelde kapalıdır; fiyat görebilmesi için 1. listeye alınır.
    ok(await service.from('xml_birinci_liste_musterileri').insert({ musteri_id: xml.musteriId }).select())
    const belgeler = Object.fromEntries(['on-bilgilendirme', 'mesafeli-satis-sozlesmesi', 'teslimat-kargo', 'iade-iptal-cayma', 'kvkk', 'gizlilik', 'islem-rehberi', 'b2b-satis-kosullari'].map(key => [key, `Yalnız izole kabul testi koşulları. ${key} `.repeat(8)]))
    ok(await service.from('commerce_configuration').update({ seller: { seller_name: 'Yalnız İzole Satıcı', address: 'Yalnız izole adres', phone: '05550000001', kep: 'kep@example.test', tax_number: 'TEST-VKN', email: 'seller@example.test', chamber: 'İzole Oda' },
      documents: belgeler, shipping_mode: 'flat', shipping_fee: 12.5, consumer_ready: true, business_ready: true }).eq('id', true).select())
    ok(await service.from('checkout_payment_settings').update({ havale_enabled: true, bank_name: 'İzole Banka', account_name: 'İzole Hesap', iban: 'TR330006100519786457841326' }).eq('id', true).select())
    ok(await service.from('urun_stoklari').insert({ id: stokId, urun_id: urunId, birim_turu: 'adet', birim_adedi: 7, birim_adedi_turu: 'adet', stok_birimi: 'adet', stok_grubu: 'hepsi', fiyat: 400, stok_miktari: 50, min_siparis_miktari: 1, aktif: true, aktif_durum: true }).select())
    ok(await admin.client.from('bakiye_kampanyalari').insert({ ad: 'İzole test kampanyası', alt_tutar: 1000, hediye_turu: 'tutar', hediye_degeri: 100 }).select())

    // Bayi ekrandan dekontlu talep açar, yönetici ekrandan onaylar.
    const yonetim = await (await browser.newContext({ viewport: { width: 390, height: 900 } })).newPage()
    await Promise.all([girisYap(page, bayi.email), girisYap(yonetim, admin.email)])
    await page.goto('/bakiyem')
    await page.getByLabel('Yüklemek istediğiniz tutar (TL)').fill('1.000')
    await expect(page.getByText(/bakiyenize geçecek/)).toContainText('₺1.100,00')
    await page.locator('input[type=file]').setInputFiles({ name: 'dekont.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 izole test') })
    await page.getByRole('button', { name: 'Yükleme talebi gönder' }).click()
    await expect(page.getByText(/BK\d+ numaralı talebiniz alındı/)).toBeVisible({ timeout: 15_000 })
    const talep = ok(await bayi.client.from('bakiye_talepleri').select('id, talep_no, durum').single())
    // Dekontu yalnız sahibi ve yönetici açar; başka müşteri talebi göremez.
    const dekont = (client: SupabaseClient) => client.functions.invoke('bakiye', { body: { action: 'dekont', talepId: talep.id } })
    const adres = (await dekont(admin.client)).data.data.url as string
    expect((await (await fetch(adres.replace(/^http:\/\/[^/]+/, url))).text()).startsWith('%PDF-')).toBe(true)
    expect((await dekont(xml.client)).error).toBeTruthy()
    expect(ok(await xml.client.from('bakiye_talepleri').select('id'))).toEqual([])
    const sahte = await bayi.client.functions.invoke('bakiye', { body: { action: 'talep', tutar: 50, anahtar: crypto.randomUUID(), dekont: `data:application/pdf;base64,${Buffer.from('MZ sahte').toString('base64')}` } })
    expect(sahte.error).toBeTruthy()

    await yonetim.goto('/admin/bakiye')
    await expect(yonetim.getByRole('heading', { name: 'İzole Test Bayisi' })).toBeVisible()
    await yonetim.getByRole('button', { name: 'Onayla', exact: true }).click()
    await yonetim.getByRole('button', { name: 'Para geldi, bakiyeye ekle' }).click()
    await expect(yonetim.getByText('₺1.100,00 bakiyeye eklendi')).toBeVisible()
    expect(await bakiye(bayi.musteriId)).toEqual([1000, 100])

    // Aynı anda beş onay: yalnız biri geçer.
    const ikinci = ok(await bayi.client.functions.invoke('bakiye', { body: { action: 'talep', tutar: 200, anahtar: crypto.randomUUID() } })).data
    const onaylar = await Promise.all(Array.from({ length: 5 }, () => admin.client.rpc('bakiye_talep_karar', { p_talep_id: ikinci.id, p_onay: true, p_tutar: 200 })))
    expect(basarili(onaylar)).toHaveLength(1)
    expect(await bakiye(bayi.musteriId)).toEqual([1200, 100])
    // Aynı elle işlem anahtarı beş kez gönderilirse bir kez işlenir.
    const anahtar = crypto.randomUUID()
    expect(basarili(await Promise.all(Array.from({ length: 5 }, () => elle(admin.client, bayi.musteriId, 50, anahtar))))).toHaveLength(5)
    expect(await bakiye(bayi.musteriId)).toEqual([1250, 100])

    // Müşteri bakiyeyi doğrudan değiştiremez.
    for (const denenen of [bayi.client.from('bakiye_hesaplari').update({ ana_bakiye: 99999 }).eq('musteri_id', bayi.musteriId), bayi.client.from('bakiye_talepleri').insert({ musteri_id: bayi.musteriId, tutar: 5 }),
      elle(bayi.client, bayi.musteriId, 500), bayi.client.rpc('bakiye_hareket_yaz', { p_musteri_id: bayi.musteriId, p_tur: 'havale', p_ana: 500, p_hediye: 0, p_aciklama: 'x', p_anahtar: 'sahte-1' }),
      bayi.client.rpc('bakiye_talep_karar', { p_talep_id: talep.id, p_onay: true, p_tutar: 1000 })]) expect((await denenen).error).toBeTruthy()
    expect(ok(await bayi.client.from('bakiye_kampanyalari').update({ hediye_degeri: 999 }).neq('ad', '').select())).toEqual([])
    expect(await bakiye(bayi.musteriId)).toEqual([1250, 100])

    // Bayi sepeti bakiyesinden öder; tutarı sunucu belirler (400 + 12,50 kargo).
    ok(await bayi.client.rpc('add_cart_item', { p_stok_varyant_id: stokId, p_miktar: 1 }))
    await page.goto('/sepet')
    await page.getByRole('radio', { name: /Bakiyemden öde/ }).check()
    await page.getByRole('button', { name: 'Sipariş bilgilerini incele' }).click()
    await page.getByRole('region', { name: 'Sipariş ön bilgilendirmesi' }).getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Bakiyemden öde ve siparişi ver' }).click()
    await expect(page).toHaveURL(/odeme-basarili\?order_id=/, { timeout: 20_000 })
    await expect(page.getByText('₺412,50 bakiyenizden düşüldü.')).toBeVisible()
    const siparisId = new URL(page.url()).searchParams.get('order_id')!
    expect(await bakiye(bayi.musteriId)).toEqual([837.5, 100])
    expect(ok(await service.from('urun_stoklari').select('stok_miktari').eq('id', stokId).single()).stok_miktari).toBe(49)

    // Yönetici ekrandan iptal eder; tutar bir kez döner, stok geri gelir.
    await yonetim.goto('/admin/siparisler')
    yonetim.on('dialog', dialog => { expect(dialog.message()).toContain('müşterinin bakiyesine geri döner'); void dialog.accept() })
    const siparisNo = ok(await service.from('siparisler').select('siparis_no').eq('id', siparisId).single()).siparis_no
    await yonetim.getByLabel(`Siparis ${siparisNo} durumu`).selectOption('iptal_edildi')
    await expect(yonetim.getByText('Sipariş durumu güncellendi!')).toBeVisible({ timeout: 15_000 })
    await admin.client.functions.invoke('admin-order-status', { body: { orderId: siparisId, status: 'iptal_edildi' } })
    expect(await bakiye(bayi.musteriId)).toEqual([1250, 100])
    expect(ok(await service.from('urun_stoklari').select('stok_miktari').eq('id', stokId).single()).stok_miktari).toBe(50)
    await page.goto('/bakiyem')
    await expect(page.getByText('Sipariş iadesi')).toBeVisible()
    await expect(page.locator('.balance')).toContainText('₺1.350,00')

    // XML: bakiye bir siparişe yeter; aynı anda dört ayrı sipariş ve aynı siparişin tekrarı.
    const secenek = (await xml.client.functions.invoke('xml-musteri-siparis', { body: { action: 'options' } })).data.data
    const xmlSiparis = (key: string) => xml.client.functions.invoke('xml-musteri-siparis', { body: { action: 'create', platform: 'kendim', carrier: secenek.carriers[0].id, packaging: false, paymentMethod: 'bakiye', idempotencyKey: key,
      items: [{ urun_id: urunId, birim_turu: 'adet', birim_adedi: 7, birim_adedi_turu: 'adet', miktar: 1 }] } })
    ok(await elle(admin.client, xml.musteriId, 700))
    const xmlSonuc = await Promise.all(Array.from({ length: 4 }, () => xmlSiparis(crypto.randomUUID())))
    const xmlHatalari = await Promise.all(xmlSonuc.map(async result => result.error ? (result.error as any).context.clone().text() : 'tamam'))
    expect(basarili(xmlSonuc), xmlHatalari.join('\n')).toHaveLength(1)
    expect(xmlSonuc.filter(result => (result.error as any)?.context?.status === 409)).toHaveLength(3)
    const xmlSiparisId = basarili(xmlSonuc)[0].data.data.siparisId as string
    const tutar = Number(ok(await service.from('siparisler').select('toplam_tutar').eq('id', xmlSiparisId).single()).toplam_tutar)
    expect(await bakiye(xml.musteriId)).toEqual([700 - tutar, 0])
    expect(basarili(await Promise.all([1, 2, 3].map(() => xmlSiparis(xmlSiparisId))))).toHaveLength(3)
    expect(ok(await service.from('siparisler').select('id').eq('musteri_id', xml.musteriId))).toHaveLength(1)
    // Ret tutarı bir kez geri verir.
    await Promise.all([1, 2, 3].map(() => admin.client.functions.invoke('admin-order-event', { body: { orderId: xmlSiparisId, decision: 'reject' } })))
    expect(ok(await service.from('siparisler').select('siparis_durumu').eq('id', xmlSiparisId).single()).siparis_durumu).toBe('iptal_edildi')
    expect(await bakiye(xml.musteriId)).toEqual([700, 0])

    // Defter toplamı hesapla birebir aynıdır.
    for (const kisi of [bayi, xml]) {
      const satirlar = ok(await service.from('bakiye_hareketleri').select('ana_tutar, hediye_tutar').eq('musteri_id', kisi.musteriId))
      expect([satirlar.reduce((sum, row) => sum + Number(row.ana_tutar), 0), satirlar.reduce((sum, row) => sum + Number(row.hediye_tutar), 0)]).toEqual(await bakiye(kisi.musteriId))
    }
  } finally {
    for (const { name } of ok(await service.storage.from('siparis-fisleri').list('bakiye'))) {
      const dosyalar = ok(await service.storage.from('siparis-fisleri').list(`bakiye/${name}`)).map(file => `bakiye/${name}/${file.name}`)
      if (testMusterileri.has(name) && dosyalar.length) await service.storage.from('siparis-fisleri').remove(dosyalar)
    }
    const { version, published_at, ...ayar } = eskiAyar; void version; void published_at
    await service.from('commerce_configuration').update(ayar).eq('id', true)
    await service.from('checkout_payment_settings').update(eskiOdeme).eq('id', true)
    if (kisiler.length) temizle(kisiler, stokId)
  }
})

// Hareket defteri silinemez olduğundan test kayıtları yalnız yerel kapsayıcıda, tetikleyiciler kapalıyken temizlenir.
function temizle(kisiler: string[], stokId: string) {
  const liste = kisiler.map(id => `'${id}'::uuid`).join(',')
  const musteri = `(SELECT id FROM musteriler WHERE user_id IN (${liste}))`, siparis = `(SELECT id FROM siparisler WHERE musteri_id IN ${musteri})`
  const sql = `SET session_replication_role=replica; BEGIN;
    CREATE TEMP TABLE s ON COMMIT DROP AS SELECT id FROM siparisler WHERE musteri_id IN ${musteri};
    DO $$ DECLARE t record; BEGIN
      FOR t IN SELECT c.conrelid::regclass AS tablo, a.attname AS sutun FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
        WHERE c.contype='f' AND c.confrelid='public.siparisler'::regclass LOOP EXECUTE format('DELETE FROM %s WHERE %I IN (SELECT id FROM s)', t.tablo, t.sutun); END LOOP; END $$;
    DELETE FROM bakiye_hareketleri WHERE musteri_id IN ${musteri}; DELETE FROM bakiye_talepleri WHERE musteri_id IN ${musteri}; DELETE FROM bakiye_hesaplari WHERE musteri_id IN ${musteri};
    DELETE FROM bakiye_kampanyalari WHERE ad='İzole test kampanyası';
    DELETE FROM siparisler WHERE id IN ${siparis};
    DELETE FROM xml_birinci_liste_musterileri WHERE musteri_id IN ${musteri};
    DELETE FROM sepet_items WHERE musteri_id IN ${musteri}; DELETE FROM stok_rezervasyonlari WHERE musteri_id IN ${musteri}; DELETE FROM checkout_reviews WHERE customer_id IN ${musteri};
    DELETE FROM urun_stoklari WHERE id='${stokId}'; DELETE FROM endpoint_rate_limits WHERE user_id IN (${liste});
    DELETE FROM bayiler WHERE kullanici_id IN (${liste}); DELETE FROM admin_users WHERE user_id IN (${liste}); DELETE FROM musteriler WHERE user_id IN (${liste}); COMMIT;
    SET session_replication_role=origin; DELETE FROM auth.users WHERE id IN (${liste});`
  execFileSync('docker', ['exec', '-i', 'supabase_db_Efsane_Baharat', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], { input: sql, stdio: ['pipe', 'ignore', 'inherit'] })
}
