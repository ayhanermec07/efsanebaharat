// Kayıt formu kullanılmadan açılan hesaplarda profil tetikleyicisi boş ad/soyad
// yerine "Bilinmiyor" yazar. Bu değer gerçek bir isim gibi gösterilmez.
const PLACEHOLDER = 'bilinmiyor'

export function namePart(value: string | null | undefined) {
  const text = (value || '').trim()
  return text.toLocaleLowerCase('tr-TR') === PLACEHOLDER ? '' : text
}

export function customerDisplayName(customer: { ad?: string | null; soyad?: string | null } | null | undefined) {
  return [namePart(customer?.ad), namePart(customer?.soyad)].filter(Boolean).join(' ')
}
