const publicPages: Record<string, { title: string; description: string }> = {
  '/': { title: 'Efsane Baharat', description: 'Efsane Baharat ürünlerini ve mağaza sayfalarını keşfedin.' },
  '/urunler': { title: 'Ürünler | Efsane Baharat', description: 'Efsane Baharat ürünlerini inceleyin.' },
  '/en-cok-satan': { title: 'En Çok Satanlar | Efsane Baharat', description: 'Efsane Baharat mağazasında en çok satan ürünleri inceleyin.' },
  '/kampanyalar': { title: 'Kampanyalar | Efsane Baharat', description: 'Efsane Baharat mağazasındaki güncel kampanyaları inceleyin.' },
  '/bize-ulasin': { title: 'Bize Ulaşın | Efsane Baharat', description: 'Efsane Baharat ile iletişime geçin.' }
}

const draftLegalTitles: Record<string, string> = {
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

export function seoForPath(path: string, origin: string) {
  const normalizedPath = path === '/' ? '/' : path.replace(/\/+$/, '')
  const publicPage = publicPages[normalizedPath]
  if (publicPage) return {
    ...publicPage,
    canonical: new URL(normalizedPath, origin).href,
    robots: 'index,follow'
  }

  // Ürün detayları Google'a açıktır. Başlık/açıklama ürün yüklenince UrunDetay
  // tarafından ürün adıyla güncellenir (bkz. lib/productSeo.ts).
  if (/^\/urun\/[^/]+$/.test(normalizedPath)) return {
    title: 'Ürün | Efsane Baharat',
    description: 'Efsane Baharat ürününü inceleyin.',
    canonical: new URL(normalizedPath, origin).href,
    robots: 'index,follow'
  }

  const title = draftLegalTitles[normalizedPath] || (normalizedPath.startsWith('/admin') ? 'Yönetim' : privatePageTitles[normalizedPath] || 'Sayfa')
  return {
    title: `${title} | Efsane Baharat`,
    description: 'Efsane Baharat',
    canonical: null,
    robots: 'noindex,nofollow'
  }
}
