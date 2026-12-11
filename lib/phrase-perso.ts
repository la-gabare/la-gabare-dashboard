// Phrase personnelle du mail de présentation : un fait vrai sur le domaine, tiré de ce que l'audit a relevé en base.
// Les faits sont extraits par des règles (pas par le modèle) ; Claude ne fait que les mettre en une phrase naturelle.
// Sans fait exploitable : aucune phrase, le message garde ses crochets et l'envoi reste bloqué.

export interface DomaineAudit { nom: string; appellation?: string | null; commune?: string | null; site?: string | null; indices?: string | null }

export type Fait = 'sans_site' | 'site_inaccessible' | 'http_seul' | 'pas_mobile' | 'pas_de_boutique'

// Du plus important au moins important : on n'en garde qu'un ou deux.
export function faitsDomaine(d: DomaineAudit): Fait[] {
  const i = (d.indices || '').toLowerCase()
  const faits: Fait[] = []
  if (!(d.site || '').trim()) faits.push('sans_site')
  else if (/inaccessible|non joignable/.test(i)) faits.push('site_inaccessible')
  else {
    if (/http seulement|sans https|pas de https/.test(i)) faits.push('http_seul')
    if (/non adapté mobile|pas adapté mobile/.test(i)) faits.push('pas_mobile')
    if (/boutique en ligne\s*:?\s*non détectée|boutique non détectée|pas de boutique/.test(i)) faits.push('pas_de_boutique')
  }
  return faits.slice(0, 2)
}

// Formulation prudente : ce qui a été relevé, sans affirmer plus (« lors de mon passage », « je n'ai pas vu »).
const SENS: Record<Fait, string> = {
  sans_site: 'je n\'ai pas trouvé de site à son nom',
  site_inaccessible: 'son site ne s\'ouvrait pas lors de mon passage',
  http_seul: 'son site s\'ouvre sans connexion sécurisée (http, avec un avertissement « non sécurisé » dans le navigateur)',
  pas_mobile: 'son site semble peu adapté à la lecture sur téléphone',
  pas_de_boutique: 'je n\'ai pas vu de vente en ligne sur son site',
}

// Phrase de secours, sans modèle : toujours vraie par construction.
export function phraseSecours(d: DomaineAudit, faits = faitsDomaine(d)): string | null {
  const f = faits[0]
  if (!f) return null
  const quoi = d.appellation ? `vos vins en ${d.appellation}` : 'vos vins'
  switch (f) {
    case 'sans_site': return `Je n'ai pas trouvé de site à votre nom, alors que ${quoi} méritent d'être vus.`
    case 'site_inaccessible': return `Votre site ne s'ouvrait pas lors de mon passage : vos clients qui vous cherchent risquent de tomber sur une erreur.`
    case 'http_seul': return `Votre site s'ouvre avec un avertissement « non sécurisé » dans le navigateur, ce qui peut faire fuir des visiteurs.`
    case 'pas_mobile': return `Sur téléphone, votre site me semble difficile à lire, alors que beaucoup de visiteurs vous cherchent depuis leur mobile.`
    case 'pas_de_boutique': return `Je n'ai pas vu de vente en ligne sur votre site, alors que ${quoi} pourraient se commander à distance.`
  }
}

// Une phrase acceptable : une ligne, sans crochets, de longueur raisonnable.
export const phraseValide = (s: string) => s.length >= 20 && s.length <= 320 && !/[\[\]\n]/.test(s)

export const CONSIGNE = `Tu écris UNE phrase d'accroche pour un e-mail de prospection envoyé par Alexandre, qui crée des sites pour des domaines viticoles de la Loire.
Règles strictes :
- français, vouvoiement, à la première personne (« je »), 35 mots maximum, une seule phrase ;
- tu t'appuies UNIQUEMENT sur les faits fournis ; tu n'ajoutes aucun autre détail (pas d'année, de chiffre, de cuvée, de démarche bio, de compliment inventé) ;
- ton simple et respectueux, sans critique dure, sans promesse, sans mot « agence » ni « nous » ;
- tu réponds par la phrase seule, sans guillemets.`

// Appel au modèle (variable ANTHROPIC_API_KEY, déjà utilisée par l'audit gratuit). Toute erreur ou réponse douteuse -> phrase de secours.
export async function genererPhrase(d: DomaineAudit): Promise<{ phrase: string; origine: 'ia' | 'secours' } | null> {
  const faits = faitsDomaine(d)
  const secours = phraseSecours(d, faits)
  if (!secours) return null
  if (!process.env.ANTHROPIC_API_KEY) return { phrase: secours, origine: 'secours' }
  try {
    const { default: Anthropic } = await import('@anthropic-ai/sdk')
    const r = await new Anthropic().messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 200,
      system: CONSIGNE,
      messages: [{ role: 'user', content: `Domaine : ${d.nom}\nAppellation : ${d.appellation || 'non précisée'}\nFaits relevés (à reformuler, rien d'autre) :\n${faits.map((f) => `- ${SENS[f]}`).join('\n')}` }],
    }, { timeout: 15_000, maxRetries: 1 })
    const t = r.content.find((b) => b.type === 'text')
    const phrase = t && t.type === 'text' ? t.text.trim().replace(/^["«\s]+|["»\s]+$/g, '') : ''
    return phraseValide(phrase) ? { phrase, origine: 'ia' } : { phrase: secours, origine: 'secours' }
  } catch (e) {
    console.warn('phrase personnelle : secours utilisé', e instanceof Error ? e.message : e)
    return { phrase: secours, origine: 'secours' }
  }
}
