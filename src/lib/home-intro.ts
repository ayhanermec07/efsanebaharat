import type { CampaignSlide } from './home-campaigns'
import { STORE_HEADING } from './seo'

export const INTRO_SESSION_KEY = 'efsane-spice-intro-seen'
export function shouldPlayIntro(seen: boolean, reducedMotion: boolean) {
  return !seen && !reducedMotion
}
export function withBotanicalSlide(campaigns: CampaignSlide[]): CampaignSlide[] {
  return [{ id: 'botanical', title: STORE_HEADING, href: '/urunler', image: '' }, ...campaigns]
}
