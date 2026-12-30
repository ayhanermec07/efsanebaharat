// Sayfa başlıkları, açıklamaları ve Google indeks kuralları. Öncelik perakende müşteri;
// toptan/bayi ve Antalya yerel aramaları da açıklamalarda yer alır. Derleme sonrası
// ön-üretim betiği (scripts/prerender.mjs) de aynı metinleri kullanır.
export const SITE_NAME = 'Efsane Baharat'
export const STORE_HEADING = 'Baharat, bitki çayı ve aktar ürünleri'

export function storefrontStructuredData(path: string, origin: string, business: { address: string; phoneHref: string }) {
  const store = {
    '@context': 'https://schema.org', '@type': 'WholesaleStore', '@id': `${origin}/#store`,
    name: SITE_NAME, url: `${origin}/`, logo: `${origin}/icon-512.png`,
    telephone: business.phoneHref.replace(/^tel:/, ''), areaServed: 'TR',
    address: { '@type': 'PostalAddress', streetAddress: business.address, addressCountry: 'TR' },
  }
  if (path === '/') {
    return [store, { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${origin}/#website`,
      name: SITE_NAME, url: `${origin}/`, inLanguage: 'tr-TR' }]
  }
  if (path === '/bize-ulasin') return [store]
  if (path === '/urunler') {
    return [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Ana sayfa', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Ürünler', item: `${origin}/urunler` },
      ] }]
  }
  return []
}

export function categoryAbout(name: string, own?: string | null) {
  if (own?.trim()) return own.trim()
  switch (name.toLocaleLowerCase('tr-TR')) {
    case 'karabiber çeşitleri':
      return 'Tane karabiberi öğütücüde taze çekebilir, toz karabiberi soslara ve yemeklere doğrudan ekleyebilirsiniz. Seçim yaparken öğütme biçimini, paket gramajını ve ne sıklıkta kullanacağınızı karşılaştırın.'
    case 'tarçın çeşitleri':
      return 'Çubuk tarçını içecek ve kompostolara aroma vermek, toz tarçını tatlılara ve hamur işlerine karıştırmak için tercih edebilirsiniz. Ürünleri tarçının biçimine, paket gramajına ve kullanımınıza göre karşılaştırın.'
    case 'baharat karışımları':
      return 'Kullanacağınız yemeğe göre karışımın içindekiler listesini inceleyin. İçerikte tuz varsa yemeğe ekleyeceğiniz tuzu buna göre ayarlayın. Alerjen bilgisi ve paket gramajı ürün bazında değişebilir.'
    case 'kahve çeşitleri':
      return 'Kahve seçerken öğütme biçimini ve hazırlama yöntemini birlikte değerlendirin. Cezve için ince öğütülmüş Türk kahvesi aranır. Karışımlarda ise kahve dışındaki malzemeleri ve paket miktarını etiketten kontrol edin.'
    case 'yeşil, beyaz ve siyah çaylar':
      return 'Yeşil, beyaz ve siyah çayların tadı ve demleme koşulları farklı olabilir. Daha hafif veya daha yoğun bir içim ararken ürünün çay türüne ve paket üzerindeki su sıcaklığı ile demleme süresi önerisine bakın.'
    default:
      return null
  }
}

export const publicPages: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'Efsane Baharat | Antalya Baharat Toptancısı, Online Perakende Satış',
    description: 'Antalya merkezli baharat ve doğal ürün toptancısı. Baharat, bitki çayı, kuru ot, doğal yağ ve sirkeyi online satın alın; Türkiye geneline kargo, bayilere toptan fiyat.'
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
  '/tarifler': {
    title: 'Tarif Defteri: Baharatlı Tarifler | Efsane Baharat',
    description: 'Pul biberli çılbır, zerdeçallı bademli pilav ve güllü limonata: malzemeleri ve adım adım hazırlanışıyla baharatlı tarifler.'
  },
  '/tarif/pul-biberli-cilbir': {
    title: 'Pul biberli çılbır Tarifi | Efsane Baharat',
    description: 'Süzme yoğurt, poşe yumurta ve köpürtülmüş tereyağında pul biberle 15 dakikada çılbır tarifi.'
  },
  '/tarif/zerdecalli-bademli-pilav': {
    title: 'Zerdeçallı bademli pilav Tarifi | Efsane Baharat',
    description: 'Basmati pirinci, zerdeçal ve kavrulmuş file bademle 30 dakikada altın renkli pilav tarifi.'
  },
  '/tarif/gullu-limonata': {
    title: 'Güllü limonata Tarifi | Efsane Baharat',
    description: 'Demlenmiş gül goncası, taze limon ve naneyle 20 dakikada güllü limonata tarifi.'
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
  '/favoriler': 'Favorilerim',
  '/hesabim': 'Hesabım',
  '/sorularim': 'Sorularım',
  '/bayi-panel': 'Bayi Paneli',
  '/bayi-dashboard': 'Bayi Paneli',
  '/xml-siparis': 'XML Sipariş',
  '/xml-siparislerim': 'XML Siparişlerim',
  '/bakiyem': 'Bakiyem',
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

export function markMissingPage() {
  const robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
  if (robots) robots.content = 'noindex,follow'
  document.head.querySelector('link[rel="canonical"]')?.remove()
  document.head.querySelector('meta[property="og:url"]')?.remove()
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
