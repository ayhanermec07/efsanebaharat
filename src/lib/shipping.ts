import { useEffect, useState } from 'react'
import { publicSupabase } from './supabase'
import { formatPrice } from './currency'

// Kargo ücreti ve ücretsiz kargo sınırı yalnız bilgilendirme için okunur;
// siparişteki kesin kargo bedelini sunucu (checkout incelemesi) hesaplar.
export type ShippingInfo = { mode: string | null; fee: number | null; freeThreshold: number | null }

let cached: Promise<ShippingInfo | null> | null = null

function loadShippingInfo(): Promise<ShippingInfo | null> {
  if (!cached) {
    cached = Promise.resolve(
      publicSupabase.from('commerce_configuration')
        .select('shipping_mode, shipping_fee, free_shipping_threshold')
        .limit(1)
        .maybeSingle(),
    ).then(({ data, error }) => {
      if (error || !data) return null
      const fee = data.shipping_fee == null ? null : Number(data.shipping_fee)
      const freeThreshold = data.free_shipping_threshold == null ? null : Number(data.free_shipping_threshold)
      return { mode: data.shipping_mode ?? null, fee: Number.isFinite(fee) ? fee : null, freeThreshold: Number.isFinite(freeThreshold) && Number(freeThreshold) > 0 ? freeThreshold : null }
    }, () => null)
  }
  return cached
}

export function useShippingInfo(): ShippingInfo | null {
  const [info, setInfo] = useState<ShippingInfo | null>(null)
  useEffect(() => {
    let active = true
    void loadShippingInfo().then((value) => { if (active) setInfo(value) })
    return () => { active = false }
  }, [])
  return info
}

// 750,01 gibi sınırlar müşteriye "750 TL üzeri" olarak gösterilir.
export function freeShippingLabel(threshold: number): string {
  return `${formatPrice(Math.floor(threshold)).replace(/,00$/, '')} üzeri`
}

// Sunucudaki kuralın aynısı: indirimli tutar sınırı geçerse kargo ücretsiz.
export function estimateShipping(info: ShippingInfo | null, amount: number): number | null {
  if (!info) return null
  if (info.mode === 'free' || (info.freeThreshold != null && amount >= info.freeThreshold)) return 0
  if (info.mode === 'flat' && info.fee != null) return info.fee
  return null
}

export function shippingSummary(info: ShippingInfo | null): string | null {
  if (!info) return null
  if (info.mode === 'free') return 'Kargo ücretsiz.'
  if (info.freeThreshold && info.fee) return `${freeShippingLabel(info.freeThreshold)} siparişlerde kargo ücretsiz, altında kargo ${formatPrice(info.fee)}.`
  if (info.freeThreshold) return `${freeShippingLabel(info.freeThreshold)} siparişlerde kargo ücretsiz.`
  if (info.fee === 0) return 'Kargo ücretsiz.'
  if (info.fee) return `Kargo ücreti ${formatPrice(info.fee)}.`
  return null
}
