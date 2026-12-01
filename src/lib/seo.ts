// Sayfa başlıkları, açıklamaları ve Google indeks kuralları. Öncelik perakende müşteri;
// toptan/bayi ve Antalya yerel aramaları da açıklamalarda yer alır. Derleme sonrası
// ön-üretim betiği (scripts/prerender.mjs) de aynı metinleri kullanır.
export const SITE_NAME = 'Efsane Baharat'

export const publicPages: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'Efsane Baharat | Baharat, Bitki Çayı ve Aktar Ürünleri Online',
    description: 'Baharat, kuru otlar, bitki çayları, doğal yağlar ve aktar ürünlerini Efsane Baharat\'tan online satın alın. Antalya\'dan Türkiye\'nin her yerine kargo, bayilere toptan fiyat.'
  },
  '/urunler': {
    title: 'Tüm Ürünler: Baharat, Bitki Çayı ve Aktar Ürünleri | Efsane Baharat',
    description: 'Baharatlar, bitki çayları, tohumlar, doğal yağlar ve kişisel bakım ürünleri. Kilo ve paket seçenekleri, güvenli ödeme ve hızlı kargo.'
  },
  '/en-cok-satan': {
    title: 'En Çok Satan Baharat ve Aktar Ürünleri | Efsane Baharat',
    description: 'Efsane Baharat müşterilerinin en çok tercih ettiği baharat, bitki çayı ve aktar ürünleri.'
  },
  '/kampanyalar': {
    title: 'Kampanyalı Baharat ve Aktar Ürünleri | Efsane Baharat',
    description: 'Efsane Baharat\'taki güncel indirimler ve kampanyalı ürünler.'
  },
  '/bize-ulasin': {
    title: 'İletişim | Efsane Baharat Antalya',
    description: 'Efsane Baharat ile WhatsApp, telefon veya iletişim formu üzerinden iletişime geçin. Sipariş, iade ve bayilik soruları için bize yazın.'
  }
}

export const legalPageTitles: Record<string, string> = {
  '/on-bilgilendirme': 'Ön Bilgilendirme Formu',
  '/mesafeli-satis-sozlesmesi': 'Mesafeli Satış Sözleşmesi',
  '/teslimat-kargo': 'Teslimat ve Kargo Politikası',
  '/iade-iptal-cayma': 'İade / İptal / Cayma Hakkı Politikası',
  '/kvkk': 'KVKK Aydınlatma Metni',
  '/gizlilik': 'Gizlilik Politikası',
  '/islem-rehberi': 'İşlem Rehberi',
  '/b2b-satis-kosullari': 'Bayi ve Toptan Satış Koşulları',
}

// Google'a kapalı sayfaların sekme başlıkları.
const privatePageTitles: Record<string, string> = {
  '/giris': 'Giriş',
  '/kayit': 'Kayıt',
  '/sepet': 'Sepetim',
  '/hesabim': 'Hesabım',
  '/sorularim': 'Sorularım',
  '/bayi-panel': 'Bayi Paneli',
  '/bayi-dashboard': 'Bayi Paneli',
  '/xml-siparis': 'XML Sipariş',
  '/xml-siparislerim': 'XML Siparişlerim',
  '/odeme-basarili': 'Ödeme Başarılı',
  '/odeme-basarisiz': 'Ödeme Başarısız',
  '/sifre-sifirla': 'Şifre Sıfırlama',
  '/sifre-yenile': 'Yeni Şifre',
}

export function categoryTitle(name: string) {
  return `${name} Satın Al | ${SITE_NAME}`
}

export function categoryDescription(name: string, own?: string | null) {
  const text = own?.replace(/\s+/g, ' ').trim()
  if (text && text.length >= 50) return text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text
  return `${name} çeşitlerini Efsane Baharat'ta inceleyin. Uygun fiyat, güvenli ödeme ve hızlı kargo; bayilere toptan satış.`
}

export function legalDescription(title: string) {
  return `${SITE_NAME} ${title.toLocaleLowerCase('tr-TR')}: alışveriş, teslimat, iade ve kişisel verilerle ilgili bilgiler.`
}

export function seoForPath(path: string, origin: string) {
  const normalizedPath = path === '/' ? '/' : path.replace(/\/+$/, '')
  const publicPage = publicPages[normalizedPath]
  if (publicPage) return {
    ...publicPage,
    canonical: new URL(normalizedPath, origin).href,
    robots: 'index,follow'
  }

  // Ürün ve kategori sayfaları Google'a açıktır. Başlık/açıklama veri yüklenince
  // UrunDetay ve KategoriSayfasi tarafından güncellenir.
  if (/^\/urun\/[^/]+$/.test(normalizedPath)) return {
    title: `Ürün | ${SITE_NAME}`,
    description: 'Efsane Baharat ürününü inceleyin.',
    canonical: new URL(normalizedPath, origin).href,
    robots: 'index,follow'
  }
  if (/^\/kategori\/[^/]+$/.test(normalizedPath)) return {
    title: `Kategori | ${SITE_NAME}`,
    description: 'Efsane Baharat kategorisindeki ürünleri inceleyin.',
    canonical: new URL(normalizedPath, origin).href,
    robots: 'index,follow'
  }

  // Yasal metinler yayımlandı: Google'a açıktır (güven ve şeffaflık sinyali).
  const legal = legalPageTitles[normalizedPath]
  if (legal) return {
    title: `${legal} | ${SITE_NAME}`,
    description: legalDescription(legal),
    canonical: new URL(normalizedPath, origin).href,
    robots: 'index,follow'
  }

  const title = normalizedPath.startsWith('/admin') ? 'Yönetim' : privatePageTitles[normalizedPath] || 'Sayfa bulunamadı'
  return {
    title: `${title} | ${SITE_NAME}`,
    description: SITE_NAME,
    canonical: null,
    robots: 'noindex,nofollow'
  }
}
