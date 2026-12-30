import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// XML müşterisinin pazaryeri siparişi: seçenekler, doğrulama ve istek gövdesi.
// Tutar ve geçerlilik sunucuda (xml-musteri-siparis) tekrar denetlenir.

export interface XmlOrderOptions {
  packaging_fee: number
  /** Her siparişe eklenen sabit dropshipping bedeli (TL). */
  dropshipping_fee?: number
  platforms: Array<{ id: string; label: string; pdf_required: boolean }>
  carriers: Array<{ id: string; label: string }>
}

export interface XmlOrderFieldsValue {
  platform: string
  carrier: string
  packaging: boolean
  barcode: string
  note: string
  firstName: string
  lastName: string
  label: File | null
  receipt: File | null
  /** havale: eskisi gibi onay/dekontla; bakiye: tutar sipariş verilirken bakiyeden ayrılır. */
  payment: 'havale' | 'bakiye'
}

export const SELF_PLATFORM = 'kendim'
export const MAX_XML_ORDER_FILE = 8 * 1024 * 1024

export const emptyXmlOrderFields: XmlOrderFieldsValue = { platform: '', carrier: '', packaging: false, barcode: '', note: '', firstName: '', lastName: '', label: null, receipt: null, payment: 'havale' }

export function useXmlOrderOptions(enabled: boolean) {
  const [options, setOptions] = useState<XmlOrderOptions | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!enabled) return
    let active = true
    supabase.functions.invoke('xml-musteri-siparis', { body: { action: 'options' } }).then(({ data, error: invokeError }) => {
      if (!active) return
      if (invokeError || data?.error || !data?.data) setError(data?.error?.message || 'Sipariş seçenekleri yüklenemedi')
      else setOptions(data.data)
    })
    return () => { active = false }
  }, [enabled])
  return { options, error }
}

/** Gönderimden önce kullanıcıya gösterilecek ilk eksik; her şey tamamsa null. */
export function xmlOrderFieldsError(value: XmlOrderFieldsValue, options: XmlOrderOptions | null) {
  const platform = options?.platforms.find((entry) => entry.id === value.platform)
  if (!platform) return 'Platform seçin'
  if (!options?.carriers.some((entry) => entry.id === value.carrier)) return 'Kargo firması seçin'
  if (platform.id !== SELF_PLATFORM && !value.barcode.trim()) return 'Barkod (kargo kodu) zorunludur'
  if (platform.pdf_required && !value.label) return `${platform.label} için kargo etiketi PDF'i zorunludur`
  const first = value.firstName.trim(); const last = value.lastName.trim()
  if ((first || last) && (first.length < 2 || last.length < 2)) return 'Müşteri adı ve soyadını birlikte yazın'
  return null
}

export function dosyaVerisi(file: File) {
  return new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = () => reject(new Error('Dosya okunamadı')); reader.readAsDataURL(file) })
}

/** xml-musteri-siparis {action:'create'} gövdesinin ürün dışı kısmı. */
export async function xmlOrderFieldsPayload(value: XmlOrderFieldsValue, options: XmlOrderOptions | null) {
  const platform = options?.platforms.find((entry) => entry.id === value.platform)
  return {
    platform: value.platform,
    carrier: value.carrier,
    packaging: value.packaging,
    barcode: value.barcode.trim(),
    note: value.note.trim(),
    customerFirstName: value.firstName.trim(),
    customerLastName: value.lastName.trim(),
    // Etiket yalnız PDF zorunlu platformlarda gönderilir; başka platforma geçilince eski dosya gitmez.
    ...(platform?.pdf_required && value.label ? { labelData: await dosyaVerisi(value.label), labelName: value.label.name } : {}),
    ...(value.receipt && value.payment === 'havale' ? { receiptData: await dosyaVerisi(value.receipt), receiptName: value.receipt.name } : {}),
  }
}

// Bakiyeden ödemede cevap kaybolursa aynı sipariş aynı anahtarla yeniden gider; sunucu ikinci kez tahsil etmez.
let bakiyeDenemesi: { imza: string; key: string } | null = null
export type XmlOrderLine = { urun_id: string; birim_turu: string; birim_adedi?: number; birim_adedi_turu?: string; miktar: number }

/** Siparişi gönderir ve sipariş numarasını döndürür; hata iletisi kullanıcıya gösterilebilir. */
export async function sendXmlOrder(items: XmlOrderLine[], value: XmlOrderFieldsValue, options: XmlOrderOptions | null): Promise<string> {
  const payload = { action: 'create', items, ...(await xmlOrderFieldsPayload(value, options)) }
  let payment = {}
  if (value.payment === 'bakiye') {
    const imza = JSON.stringify(payload)
    if (bakiyeDenemesi?.imza !== imza) bakiyeDenemesi = { imza, key: crypto.randomUUID() }
    payment = { paymentMethod: 'bakiye', idempotencyKey: bakiyeDenemesi.key }
  }
  const { data, error } = await supabase.functions.invoke('xml-musteri-siparis', { body: { ...payload, ...payment } })
  if (error || data?.error) throw new Error(await invokeErrorMessage(error, data, 'Sipariş gönderilemedi'))
  bakiyeDenemesi = null
  return String(data.data.siparisNo)
}

type UnitStock = { birim_turu: string; birim_adedi?: number | null; birim_adedi_turu?: string | null; stok_grubu?: string | null }
const unitKey = (stock: UnitStock) => `${stock.birim_turu}|${stock.birim_adedi || 100}|${stock.birim_adedi_turu || stock.birim_turu}`

/** Aynı birimde XML'e özel satır varsa genel satırı gizler; sunucu da XML satırını fiyatlar. */
export function preferXmlStocks<T extends UnitStock>(stocks: T[]) {
  const xmlUnits = new Set(stocks.filter((stock) => stock.stok_grubu === 'xml_musteri').map(unitKey))
  return stocks.filter((stock) => stock.stok_grubu === 'xml_musteri' || !xmlUnits.has(unitKey(stock)))
}

/** supabase.functions.invoke 2xx dışı yanıtta gövdeyi error.context içinde verir; sunucunun mesajını çıkarır. */
export async function invokeErrorMessage(error: unknown, data: any, fallback: string) {
  if (data?.error?.message) return String(data.error.message)
  try {
    const body = await (error as { context?: Response })?.context?.clone().json()
    if (body?.error?.message) return String(body.error.message)
  } catch { /* gövde JSON değil */ }
  return fallback
}

// Firmaların kendi sitelerinden alınan logolar (public/logos/xml). Listede olmayan kimlik baş harf rozetiyle gösterilir.
const XML_LOGO_FILES: Record<string, string> = {
  trendyol: 'trendyol.png', hepsiburada: 'hepsiburada.png', ciceksepeti: 'ciceksepeti.png', pazarama: 'pazarama.ico', n11: 'n11.png',
  idefix: 'idefix.png', amazon: 'amazon.ico', pttavm: 'pttavm.png', temu: 'temu.png', geliver: 'geliver.png', basitkargo: 'basitkargo.png',
  kargonomi: 'kargonomi.png', aras: 'aras.png', yurtici: 'yurtici.png', mng: 'mng.ico', ptt: 'ptt.png', surat: 'surat.ico',
  hepsijet: 'hepsijet.png', trendyol_express: 'trendyol_express.png', kolaygelsin: 'kolaygelsin.png', ups: 'ups.ico', dhl: 'dhl.png',
  fedex: 'fedex.ico', aramex: 'aramex.ico', horoz: 'horoz.png',
}
export const xmlLogoUrl = (id: string) => XML_LOGO_FILES[id] ? `/logos/xml/${XML_LOGO_FILES[id]}` : null

/** Yönetimin kargo eklerken seçebileceği, Türkiye'de çalışan kargo firmaları. */
export const CARRIER_CATALOG: Array<{ id: string; label: string }> = [
  { id: 'aras', label: 'Aras Kargo' }, { id: 'yurtici', label: 'Yurtiçi Kargo' }, { id: 'mng', label: 'MNG Kargo (DHL eCommerce)' },
  { id: 'ptt', label: 'PTT Kargo' }, { id: 'surat', label: 'Sürat Kargo' }, { id: 'hepsijet', label: 'HepsiJet' },
  { id: 'trendyol_express', label: 'Trendyol Express' }, { id: 'kolaygelsin', label: 'Kolay Gelsin' }, { id: 'sendeo', label: 'Sendeo' },
  { id: 'kargo_turkiye', label: 'Kargo Türkiye' }, { id: 'ups', label: 'UPS Kargo' }, { id: 'dhl', label: 'DHL Express' },
  { id: 'fedex', label: 'FedEx' }, { id: 'aramex', label: 'Aramex' }, { id: 'horoz', label: 'Horoz Lojistik' },
]
