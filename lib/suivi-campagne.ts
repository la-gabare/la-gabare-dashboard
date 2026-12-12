// Suivi de la campagne : adresses du pixel et du lien, filtre des robots, calcul des taux. Pur (utilisable côté page).

export const BASE_SUIVI = 'https://admin.la-gabare.fr'
export const urlPixel = (token: string) => `${BASE_SUIVI}/api/public/campagne/o/${token}`
export const urlClic = (token: string) => `${BASE_SUIVI}/api/public/campagne/c/${token}`
export const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Antivirus et aperçus de liens ouvrent les mails et les liens à la place du destinataire.
export const estRobot = (agent?: string | null) =>
  /bot|spider|crawl|preview|scanner|curl|wget|python|headless|safelinks|proofpoint|mimecast|barracuda|trend micro|symantec/i.test(agent || '')

// Les ouvertures et clics dans la minute qui suit un envoi sont presque toujours un contrôle automatique à la livraison.
export const DELAI_ROBOT_MS = 60_000
export const evenementRobot = (dernierEnvoiIso: string | null | undefined, maintenant = Date.now()) =>
  !!dernierEnvoiIso && maintenant - Date.parse(dernierEnvoiIso) < DELAI_ROBOT_MS

export interface DestStat { id: number; statut: string; suivi: boolean }
export interface EvtStat { destinataire_id: number; type: 'ouverture' | 'clic' }
export interface Stats {
  envoyes: number; suivis: number; ouverts: number; clics: number; reponses: number; rdv: number; refus: number
}

const ENVOYES = ['envoye', 'a_repondu', 'rdv']

export function statsCampagne(dests: DestStat[], evts: EvtStat[]): Stats {
  const envoyes = dests.filter((d) => ENVOYES.includes(d.statut))
  const suivis = new Set(envoyes.filter((d) => d.suivi).map((d) => d.id))
  const distincts = (type: EvtStat['type']) => new Set(evts.filter((e) => e.type === type && suivis.has(e.destinataire_id)).map((e) => e.destinataire_id)).size
  return {
    envoyes: envoyes.length,
    suivis: suivis.size,
    ouverts: distincts('ouverture'),
    clics: distincts('clic'),
    reponses: dests.filter((d) => d.statut === 'a_repondu' || d.statut === 'rdv').length,
    rdv: dests.filter((d) => d.statut === 'rdv').length,
    refus: dests.filter((d) => d.statut === 'refus').length,
  }
}

export const pourcent = (n: number, sur: number) => (sur > 0 ? `${Math.round((n / sur) * 100)} %` : '–')
