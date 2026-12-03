import { useEffect, useState } from 'react'
import { publicSupabase } from './supabase'

// Etkin WhatsApp hattı sekme boyunca bir kez okunur (widget ve footer ortak kullanır).
let cached: Promise<string | null> | null = null

function loadWhatsappNumber(): Promise<string | null> {
  if (!cached) {
    cached = Promise.resolve(
      publicSupabase.from('whatsapp_numbers')
        .select('phone_number')
        .eq('is_active', true)
        .limit(1)
        .maybeSingle(),
    ).then(({ data }) => {
      const number = data?.phone_number?.replace(/\D/g, '')
      return number && number.length >= 10 && number.length <= 15 ? number : null
    }, () => null)
  }
  return cached
}

export function useWhatsappNumber(): string | null {
  const [number, setNumber] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    void loadWhatsappNumber().then((value) => { if (active) setNumber(value) })
    return () => { active = false }
  }, [])
  return number
}
