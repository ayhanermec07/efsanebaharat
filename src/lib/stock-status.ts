import { useEffect, useState } from 'react'
import { offerAvailability, packagesLeft, type StockAvailability } from './product-offer'
import { publicSupabase, supabase } from './supabase'

// Kartlar stok durumunu tek tek değil, 100'lük toplu isteklerle sorar. Sonuç yalnız bilgi amaçlıdır;
// sipariş verilirken stok sunucuda yeniden denetlenir.
const TTL = 60_000
const BATCH = 100
const known = new Map<string, { at: number; value: StockAvailability | null }>()
const waiting = new Map<string, Array<() => void>>()
let timer: ReturnType<typeof setTimeout> | null = null

async function flush() {
  timer = null
  const entries = [...waiting]
  waiting.clear()
  const { data: auth } = await supabase.auth.getSession()
  const client = auth.session ? supabase : publicSupabase
  for (let start = 0; start < entries.length; start += BATCH) {
    const part = entries.slice(start, start + BATCH)
    void Promise.resolve(client.rpc('stock_availability', { p_stok_ids: part.map(([id]) => id) }, { get: true }))
      .then(({ data, error }) => {
        if (error) return
        const rows = new Map(((data || []) as StockAvailability[]).map(row => [row.stok_id, row]))
        for (const [id] of part) known.set(id, { at: Date.now(), value: rows.get(id) ?? null })
      }, () => { /* Stok bilgisi alınamazsa rozet gösterilmez. */ })
      .finally(() => part.forEach(([, done]) => done.forEach(resolve => resolve())))
  }
}

const fresh = (id: string) => {
  const entry = known.get(id)
  return entry && Date.now() - entry.at < TTL ? entry : undefined
}

export function requestStock(id: string): Promise<StockAvailability | null | undefined> {
  const entry = fresh(id)
  if (entry) return Promise.resolve(entry.value)
  return new Promise(resolve => {
    waiting.set(id, [...(waiting.get(id) || []), () => resolve(known.get(id)?.value)])
    timer ??= setTimeout(() => { void flush() }, 40)
  })
}

type Package = Parameters<typeof offerAvailability>[0] & { id: string }
export type StockStatus = { inStock: boolean | undefined; left: number | undefined }
const UNKNOWN: StockStatus = { inStock: undefined, left: undefined }

const describe = (stock: Package, value: StockAvailability | null | undefined): StockStatus =>
  ({ inStock: offerAvailability(stock, value), left: packagesLeft(stock, value) })

export const stockStatus = async (stock: Package): Promise<StockStatus> => describe(stock, await requestStock(stock.id))

export function useStockStatus(stock: Package | null | undefined): StockStatus {
  const [status, setStatus] = useState<{ id: string; value: StockStatus } | null>(null)
  const id = stock?.id
  useEffect(() => {
    if (!stock) return
    let active = true
    void stockStatus(stock).then(value => { if (active) setStatus({ id: stock.id, value }) })
    return () => { active = false }
    // Paket değişmedikçe aynı satırın yeni nesnesi yeniden sorgu başlatmaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  return status && status.id === id ? status.value : UNKNOWN
}
