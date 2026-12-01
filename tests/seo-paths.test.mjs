import assert from 'node:assert/strict'
import test from 'node:test'
import { categoryIdFromSlug, categoryPathMap, productIdFromParam, productPath, slugify } from '../src/lib/seo-paths.mjs'

const ID = 'c6f29f4c-7ab4-4bb6-accb-540b8152a5d3'

test('Türkçe karakterler okunabilir adrese çevrilir', () => {
  assert.equal(slugify('CEMİL EFENDİ KEKİK SUYU JELATİNLİ 1 LT'), 'cemil-efendi-kekik-suyu-jelatinli-1-lt')
  assert.equal(slugify('Çörek Otu & Şifalı Ürünler (100 gr)'), 'corek-otu-ve-sifali-urunler-100-gr')
  assert.equal(slugify('  ---  '), '')
  assert.ok(slugify('a'.repeat(30) + ' ' + 'b'.repeat(80)).length <= 80)
})

test('ürün adresi ad ve kimlik taşır, eski ve yeni adresten kimlik okunur', () => {
  const path = productPath({ id: ID, urun_adi: 'CEMİL EFENDİ KEKİK SUYU 1 LT' })
  assert.equal(path, `/urun/cemil-efendi-kekik-suyu-1-lt-${ID}`)
  assert.equal(productIdFromParam(path.slice(6)), ID)
  assert.equal(productIdFromParam(ID), ID)
  assert.equal(productIdFromParam(ID.toUpperCase()), ID)
  assert.equal(productIdFromParam('kekik'), null)
  assert.equal(productPath({ id: ID, urun_adi: '' }), `/urun/${ID}`)
})

test('kategori adresleri benzersizdir ve geri çözülür', () => {
  const cats = [
    { id: '1', kategori_adi: 'Bitki Çayları', ust_kategori_id: null },
    { id: '2', kategori_adi: 'Diğer', ust_kategori_id: '1' },
    { id: '3', kategori_adi: 'Baharatlar', ust_kategori_id: null },
    { id: '4', kategori_adi: 'Diğer', ust_kategori_id: '3' },
  ]
  const map = categoryPathMap(cats)
  assert.equal(map.get('1'), '/kategori/bitki-caylari')
  assert.equal(map.get('2'), '/kategori/bitki-caylari-diger')
  assert.equal(map.get('4'), '/kategori/baharatlar-diger')
  assert.equal(new Set(map.values()).size, 4)
  assert.equal(categoryIdFromSlug(cats, 'baharatlar-diger'), '4')
  assert.equal(categoryIdFromSlug(cats, 'yok'), null)
})

test('büyük harfli ürün adı okunur başlığa çevrilir', async () => {
  const { displayName } = await import('../src/lib/seo-paths.mjs')
  assert.equal(displayName('CEMİL EFENDİ KEKİK SUYU JELATİNLİ 1 LT'), 'Cemil Efendi Kekik Suyu Jelatinli 1 lt')
  assert.equal(displayName('DR FLOYA UDİ HİNDİ YAĞI 50 ML'), 'Dr Floya Udi Hindi Yağı 50 ml')
  assert.equal(displayName('ISIRGAN VE ÇÖREK OTU'), 'Isırgan ve Çörek Otu')
  assert.equal(displayName('Karışık Yazılmış Ad'), 'Karışık Yazılmış Ad')
})
