export interface RecipeItem { text: string; product?: { query: string; names: string[]; label: string } }
export interface Recipe { slug: string; name: string; minutes: number; portions: number; image: string; items: RecipeItem[]; steps: string[] }

const pulBiber = { query: 'pul biber', names: ['PUL BİBER', 'HALİS PUL BİBER', 'İPEK PUL BİBER'], label: 'Pul Biber' }
const zerdecal = { query: 'zerdeçal', names: ['ZERDEÇAL TOZ', 'ZERDEÇAL TOZ 2.SINIF'], label: 'Zerdeçal Toz' }
const gul = { query: 'gül', names: ['GONCA GÜL', 'YAPRAK GÜL', 'KARIŞIK GÜLLER'], label: 'Gonca Gül' }

// Sayfa başlığı ve açıklaması src/lib/seo.ts içindedir. Ürün bağları adla kurulur; satıştaki ürün tarif açıldığında katalogdan bulunur.
export const recipes: Recipe[] = [
  {
    slug: 'pul-biberli-cilbir', name: 'Pul biberli çılbır', minutes: 15, portions: 2, image: '/artwork/tarif/tarif0.webp',
    items: [{ text: '4 yumurta' }, { text: '1 kâse süzme yoğurt' }, { text: '1 diş sarımsak' }, { text: '2 yemek kaşığı tereyağı' }, { text: '1 tatlı kaşığı pul biber', product: pulBiber }, { text: 'Tuz ve dereotu' }],
    steps: ['Yoğurdu ezilmiş sarımsak ve tuzla çırpıp iki tabağa yayın.', 'Yumurtaları tek tek küçük bir kâseye kırın. Hafifçe kaynayan suya kaydırıp 3–4 dakika pişirin. Kevgirle alıp yoğurdun üzerine yerleştirin.', 'Tereyağını köpürtüp ocaktan alın. Pul biberi ekleyip karıştırın. Yumurtaların üzerine gezdirin ve dereotuyla servis edin.'],
  },
  {
    slug: 'zerdecalli-bademli-pilav', name: 'Zerdeçallı bademli pilav', minutes: 30, portions: 4, image: '/artwork/tarif/tarif1.webp',
    items: [{ text: '1 su bardağı basmati pirinci' }, { text: '1,5 su bardağı sıcak su' }, { text: '2 yemek kaşığı file badem' }, { text: 'Yarım çay kaşığı zerdeçal', product: zerdecal }, { text: '1 yemek kaşığı tereyağı' }, { text: 'Tuz ve maydanoz' }],
    steps: ['Bademleri kuru tavada pembeleştirip ayırın. Pirinci yıkayıp süzün.', 'Pirinci tereyağı ve zerdeçalla iki dakika kavurun. Sıcak suyu ve tuzu ekleyin. Kısık ateşte suyunu çekene kadar pişirin.', 'Kapağını açmadan on dakika dinlendirin. Badem ve kıyılmış maydanozla karıştırın.'],
  },
  {
    slug: 'gullu-limonata', name: 'Güllü limonata', minutes: 20, portions: 2, image: '/artwork/tarif/tarif2.webp',
    items: [{ text: '6 yenilebilir gül goncası', product: gul }, { text: '2 limon' }, { text: '2 su bardağı su' }, { text: '2 yemek kaşığı toz şeker' }, { text: 'Taze nane ve buz' }],
    steps: ['Bir bardak sıcak suda goncaları beş dakika demleyip süzün. Şekeri içinde eritin.', 'Limonları sıkın. Güllü karışıma limon suyunu ve bir bardak soğuk suyu ekleyip karıştırın.', 'Buz dolu bardaklara paylaştırın. Nane yapraklarıyla servis edin.'],
  },
]
