/** Hazır sayfaya gömülen veri (scripts/prerender.mjs): ilk görüntü beklemeden çıkar, güncel hali ardından yine okunur. */
export function embeddedData<T>(id: string): T | null {
  try { return JSON.parse(document.getElementById(id)?.textContent || 'null') as T | null } catch { return null }
}

/** Değişmeyen veri aynı nesne olarak kalır; bağlı istekler yeniden başlamaz. */
export function keepIfSame<T>(current: T, next: T): T {
  return JSON.stringify(current) === JSON.stringify(next) ? current : next
}
