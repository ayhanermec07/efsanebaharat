// PayTR ödeme sonunda sonuç sayfasını kendi iFrame'i içinde açar. Sayfa çerçeve içindeyse
// aynı adresi üst pencerede açar; böylece müşteri sepet ekranında küçük bir kutuda kalmaz.
type FrameWindow = { self: unknown; top: { location: { replace(url: string): void } } | null; location: { href: string } }

export function escapePaymentFrame(win: FrameWindow) {
  if (!win.top || win.top === win.self) return false
  try {
    win.top.location.replace(win.location.href)
    return true
  } catch {
    // Üst pencere başka origin ise yönlendirme yapılamaz; sayfa çerçevede kalır.
    return false
  }
}
