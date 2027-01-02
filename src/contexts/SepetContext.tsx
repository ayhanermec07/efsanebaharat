/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { getImageUrl } from '../utils/imageUtils'
import {
  cartFailure,
  classifyCartError,
  validateCartQuantity,
  type CartCommandResult,
} from '../lib/cart-commands'

export type { CartCommandResult, CartFailureReason } from '../lib/cart-commands'

interface SepetItem { stok_varyant_id: string; urun_id: string; urun_adi: string; kategori_id?: string | null; marka_id?: string | null; birim_turu: string; birim_adedi?: number; birim_adedi_turu?: string; birim_fiyat: number; miktar: number; gorsel_url?: string; min_siparis_miktari?: number }
interface SepetContextType {
  sepetItems: SepetItem[]
  sepetYukleniyor: boolean
  sepetHatasi: string | null
  bekleyenStoklar: ReadonlySet<string>
  sepeteEkle: (item: SepetItem) => Promise<CartCommandResult>
  sepettenCikar: (stokVaryantId: string) => Promise<CartCommandResult>
  miktarGuncelle: (stokVaryantId: string, miktar: number) => Promise<CartCommandResult>
  sepetiTemizle: () => Promise<CartCommandResult>
  sepetiYenile: () => Promise<boolean>
  toplamTutar: number
  toplamAdet: number
}
const SepetContext = createContext<SepetContextType | undefined>(undefined)

const CLEAR_LOCK = '*'
const SYNC_KEY = 'efsane-sepet-surumu'
// Giriş yapmamış ziyaretçinin sepeti yalnız bu tarayıcıda tutulur. Fiyatlar
// yalnız gösterim içindir; girişte satırlar sunucuya aktarılır ve sunucu fiyatı
// yeniden hesaplar.
const GUEST_KEY = 'efsane-misafir-sepeti'
const GUEST_LIMIT = 100

function readGuestCart(): SepetItem[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(GUEST_KEY) || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && typeof item.stok_varyant_id === 'string' && Number(item.miktar) > 0)
      .slice(0, GUEST_LIMIT)
      .map((item) => ({ ...item, miktar: Number(item.miktar), birim_fiyat: Number(item.birim_fiyat) || 0 }))
  } catch {
    return []
  }
}

function writeGuestCart(items: SepetItem[]) {
  try {
    if (items.length) window.localStorage.setItem(GUEST_KEY, JSON.stringify(items.slice(0, GUEST_LIMIT)))
    else window.localStorage.removeItem(GUEST_KEY)
  } catch { /* depolama kapalı olabilir */ }
}
const isPieceUnit = (unit?: string) => (unit || '').trim().toLowerCase() === 'adet'
const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false

export function SepetProvider({ children }: { children: React.ReactNode }) {
  const { user, musteriData } = useAuth()
  const [sepetItems, setSepetItems] = useState<SepetItem[]>([])
  const [sepetYukleniyor, setSepetYukleniyor] = useState(false)
  const [sepetHatasi, setSepetHatasi] = useState<string | null>(null)
  const [bekleyenStoklar, setBekleyenStoklar] = useState<ReadonlySet<string>>(() => new Set())
  const locks = useRef(new Set<string>())
  const loadSequence = useRef(0)
  const merging = useRef(false)

  const customerId = musteriData?.id
  const customerInactive = musteriData?.aktif_durum === false

  // Sepet durumu yalnız sunucudaki satırlardan kurulur; hata durumunda son
  // doğrulanmış liste korunur ve hata ayrıca gösterilir.
  const loadCart = useCallback(async (): Promise<boolean> => {
    const sequence = ++loadSequence.current
    if (!user) {
      setSepetItems(readGuestCart())
      setSepetHatasi(null)
      return true
    }
    if (!customerId || customerInactive) {
      setSepetItems([])
      setSepetHatasi(null)
      return true
    }
    setSepetYukleniyor(true)
    const { data, error } = await supabase
      .from('sepet_items')
      .select('*, urunler:urun_id(urun_adi,ana_gorsel_url,kategori_id,marka_id)')
      .eq('musteri_id', customerId)
    if (sequence !== loadSequence.current) return !error
    setSepetYukleniyor(false)
    if (error) {
      setSepetHatasi('Sepet yüklenemedi. Gösterilen liste güncel olmayabilir.')
      return false
    }
    setSepetHatasi(null)
    setSepetItems((data || []).map((row: any) => ({
      ...row,
      stok_varyant_id: row.stok_varyant_id,
      urun_adi: row.urunler?.urun_adi || '',
      kategori_id: row.urunler?.kategori_id ?? null,
      marka_id: row.urunler?.marka_id ?? null,
      birim_fiyat: Number(row.birim_fiyat),
      miktar: Number(row.miktar),
      gorsel_url: getImageUrl(row.urunler?.ana_gorsel_url),
      // Minimum kuralı sunucuda (set_cart_item) uygulanır; yetersizse özel hata döner.
      min_siparis_miktari: 1,
    })))
    return true
  }, [customerId, customerInactive, user])

  useEffect(() => { void loadCart() }, [loadCart])

  // Ziyaretçi sepeti, giriş yapan aktif müşterinin sunucu sepetine bir kez aktarılır.
  useEffect(() => {
    if (!user || !customerId || customerInactive || merging.current) return
    const guestItems = readGuestCart()
    if (!guestItems.length) return
    merging.current = true
    void (async () => {
      let failed = 0
      for (const item of guestItems) {
        const { error } = await supabase.rpc('add_cart_item', { p_stok_varyant_id: item.stok_varyant_id, p_miktar: Number(item.miktar) })
        if (error) failed++
      }
      writeGuestCart([])
      merging.current = false
      await loadCart()
      announceChange()
      if (failed === guestItems.length) toast.error('Giriş öncesi sepetinizdeki ürünler artık satışta değil veya stokta yok')
      else if (failed) toast('Giriş öncesi sepetinizdeki bazı ürünler eklenemedi (stok veya satış durumu değişmiş)')
      else toast.success('Giriş öncesi sepetiniz hesabınıza aktarıldı')
    })()
  }, [customerId, customerInactive, loadCart, user])

  // İki sekme: odak/görünürlük değişiminde ve diğer sekmenin mutation
  // sinyalinde sunucu sepeti yeniden okunur.
  useEffect(() => {
    const reload = () => { if (document.visibilityState !== 'hidden') void loadCart() }
    const onStorage = (event: StorageEvent) => { if (event.key === SYNC_KEY || event.key === GUEST_KEY) void loadCart() }
    window.addEventListener('focus', reload)
    document.addEventListener('visibilitychange', reload)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('focus', reload)
      document.removeEventListener('visibilitychange', reload)
      window.removeEventListener('storage', onStorage)
    }
  }, [loadCart])

  const announceChange = () => {
    try { window.localStorage.setItem(SYNC_KEY, String(Date.now())) } catch { /* depolama kapalı olabilir */ }
  }

  const precheck = useCallback((): CartCommandResult | null => {
    if (!user || !customerId) return cartFailure('auth_required')
    if (customerInactive) return cartFailure('account_inactive')
    if (!isOnline()) return cartFailure('network')
    return null
  }, [customerId, customerInactive, user])

  const runCommand = useCallback(async (
    lockKey: string,
    command: () => PromiseLike<{ error: any }>,
  ): Promise<CartCommandResult> => {
    const blocked = precheck()
    if (blocked) return blocked
    if (locks.current.has(lockKey) || locks.current.has(CLEAR_LOCK)) return cartFailure('busy')
    locks.current.add(lockKey)
    setBekleyenStoklar(new Set(locks.current))
    try {
      let error: any
      try {
        ({ error } = await command())
      } catch (thrown) {
        error = thrown
      }
      // Başarı da hata da sunucu sepetiyle yakınsar; iyimser state tutulmaz.
      await loadCart()
      if (error) return cartFailure(classifyCartError(error, isOnline()))
      announceChange()
      return { ok: true }
    } finally {
      locks.current.delete(lockKey)
      setBekleyenStoklar(new Set(locks.current))
    }
  }, [loadCart, precheck])

  const updateGuest = (change: (items: SepetItem[]) => SepetItem[]): CartCommandResult => {
    const next = change(readGuestCart())
    writeGuestCart(next)
    setSepetItems(next)
    return { ok: true }
  }

  const notify = (result: CartCommandResult) => {
    if ('reason' in result) toast.error(result.message, { id: `sepet-${result.reason}` })
    return result
  }

  const sepeteEkle = async (item: SepetItem) => {
    const invalid = validateCartQuantity(Number(item.miktar), isPieceUnit(item.birim_turu), 0.001)
    if (invalid) return notify(cartFailure(invalid))
    if (!user) {
      const result = updateGuest((items) => {
        const existing = items.find((candidate) => candidate.stok_varyant_id === item.stok_varyant_id)
        if (existing) return items.map((candidate) => candidate === existing ? { ...candidate, miktar: candidate.miktar + Number(item.miktar) } : candidate)
        return [...items, { ...item, miktar: Number(item.miktar) }]
      })
      toast.success(<span>Ürün sepete eklendi <Link to="/sepet">Sepete git</Link></span>, { id: 'sepete-eklendi' })
      return result
    }
    const result = await runCommand(item.stok_varyant_id, () =>
      supabase.rpc('add_cart_item', { p_stok_varyant_id: item.stok_varyant_id, p_miktar: Number(item.miktar) }))
    if (result.ok) toast.success(<span>Ürün sepete eklendi <Link to="/sepet">Sepete git</Link></span>, { id: 'sepete-eklendi' })
    return notify(result)
  }

  const sepettenCikar = async (stokVaryantId: string) => {
    if (!user) return updateGuest((items) => items.filter((item) => item.stok_varyant_id !== stokVaryantId))
    const result = await runCommand(stokVaryantId, () =>
      supabase.rpc('remove_cart_item', { p_stok_varyant_id: stokVaryantId }))
    return notify(result)
  }

  const miktarGuncelle = async (stokVaryantId: string, miktar: number) => {
    const item = sepetItems.find((candidate) => candidate.stok_varyant_id === stokVaryantId)
    if (!item) {
      await loadCart()
      return notify(cartFailure('not_in_cart'))
    }
    if (miktar <= 0) return sepettenCikar(stokVaryantId)
    const invalid = validateCartQuantity(Number(miktar), isPieceUnit(item.birim_turu), Number(item.min_siparis_miktari || 1))
    if (invalid) return notify(cartFailure(invalid))
    if (!user) return updateGuest((items) => items.map((candidate) => candidate.stok_varyant_id === stokVaryantId ? { ...candidate, miktar: Number(miktar) } : candidate))
    const result = await runCommand(stokVaryantId, () =>
      supabase.rpc('set_cart_item', { p_stok_varyant_id: stokVaryantId, p_miktar: Number(miktar) }))
    return notify(result)
  }

  const sepetiTemizle = async () => {
    if (!user) return updateGuest(() => [])
    if (locks.current.size > 0) return notify(cartFailure('busy'))
    const result = await runCommand(CLEAR_LOCK, () => supabase.rpc('clear_cart_items'))
    return notify(result)
  }

  const toplamTutar = sepetItems.reduce((sum, item) => sum + item.birim_fiyat * item.miktar, 0)
  const toplamAdet = sepetItems.reduce((sum, item) => sum + item.miktar, 0)
  return (
    <SepetContext.Provider value={{
      sepetItems, sepetYukleniyor, sepetHatasi, bekleyenStoklar,
      sepeteEkle, sepettenCikar, miktarGuncelle, sepetiTemizle, sepetiYenile: loadCart,
      toplamTutar, toplamAdet,
    }}>
      {children}
    </SepetContext.Provider>
  )
}
export function useSepet() { const context = useContext(SepetContext); if (!context) throw new Error('useSepet must be used within a SepetProvider'); return context }
