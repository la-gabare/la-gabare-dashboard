import type { Stade } from '@/lib/prospects-hm'

export const COULEURS_STADE: Record<Stade, string> = {
  prospect: '#8e8e93', pret: '#d9822b', contacte: '#2f6fd1', repondu: '#2f6fd1',
  lead: '#7b3fa0', client: '#2e8b57', abandonne: '#c9c9ce',
}

// « Vouvray (37) », « 37210 Vouvray » ou « Vouvray, Indre-et-Loire » -> « Vouvray » (pour interroger l'annuaire des communes)
export function nomCommune(brut: string): string {
  return brut.replace(/\(.*?\)/g, ' ').replace(/\b\d{5}\b/g, ' ').split(/[,;/]/)[0].replace(/\s+/g, ' ').trim()
}

// Plusieurs domaines dans la même commune : on les écarte un peu pour qu'ils restent tous cliquables (≈ 400 m max).
export function decaler(lat: number, lng: number, rang: number, total: number): [number, number] {
  if (total <= 1) return [lat, lng]
  const angle = (2 * Math.PI * rang) / total
  const rayon = 0.003 + 0.0008 * Math.floor(total / 8)
  return [lat + rayon * Math.sin(angle), lng + (rayon * Math.cos(angle)) / Math.cos((lat * Math.PI) / 180)]
}
