import { useSyncExternalStore } from 'react'

// Favoriler yalnız bu cihazda (tarayıcıda) saklanır; hesaba veya sunucuya yazılmaz.
const KEY = 'efsane-favoriler'
const LIMIT = 200
const EMPTY: string[] = []
const listeners = new Set<() => void>()
let snapshot: string[] | null = null

function read(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, LIMIT) : EMPTY
  } catch {
    return EMPTY
  }
}

const current = () => (snapshot ??= read())

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return
    snapshot = null
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage) }
}

export function toggleFavorite(id: string) {
  const ids = current()
  snapshot = ids.includes(id) ? ids.filter(value => value !== id) : [id, ...ids].slice(0, LIMIT)
  try { localStorage.setItem(KEY, JSON.stringify(snapshot)) } catch { /* Depolama kapalıysa favori yalnız bu sekmede kalır. */ }
  listeners.forEach(listener => listener())
}

export const useFavorites = () => useSyncExternalStore(subscribe, current, () => EMPTY)
