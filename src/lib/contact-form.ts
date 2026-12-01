// Girişsiz iletişim formu kuralları; sunucu (submit_contact_message) aynı kuralları uygular.
export const GUEST_CONTACT_TOPICS = ['Genel Sorular', 'Sipariş Takibi', 'İade/Değişim', 'Bayilik', 'Teknik Destek', 'Öneriler'] as const

export type GuestContactForm = { ad: string; email: string; telefon: string; konu: string; mesaj: string }
export type GuestContactErrors = Partial<Record<keyof GuestContactForm, string>>

export const GUEST_MESSAGE_MAX = 2000

export function validateGuestContact(form: GuestContactForm): GuestContactErrors {
  const errors: GuestContactErrors = {}
  const ad = form.ad.trim()
  if (ad.length < 2 || ad.length > 80) errors.ad = 'Adınızı yazın (2–80 karakter).'
  const email = form.email.trim()
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = 'Geçerli bir e-posta adresi yazın.'
  const telefon = form.telefon.trim()
  if (telefon && !/^[0-9+ ()-]{7,20}$/.test(telefon)) errors.telefon = 'Telefonu yalnız rakamla yazın (ör. 0532 000 00 00).'
  if (!(GUEST_CONTACT_TOPICS as readonly string[]).includes(form.konu)) errors.konu = 'Bir konu seçin.'
  const mesaj = form.mesaj.trim()
  if (mesaj.length < 10) errors.mesaj = 'Mesajınız en az 10 karakter olmalı.'
  else if (mesaj.length > GUEST_MESSAGE_MAX) errors.mesaj = `Mesajınız en fazla ${GUEST_MESSAGE_MAX} karakter olabilir.`
  return errors
}

export function whatsappHref(number: string) {
  const text = encodeURIComponent('Merhaba, Efsane Baharat sitesinden yazıyorum.')
  return `https://wa.me/${number}?text=${text}`
}
