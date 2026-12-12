// Mail de premier contact à un domaine viticole de la Loire : texte simple, à la première personne, une seule question oui/non.
// Campagne de prospection (pas une newsletter) : rien ne part sans aperçu puis validation explicite.
import { MARQUE_SIGNATURE, SANS, C } from '@/lib/mail-cadre'
import { esc, messageEnHtml } from '@/lib/mail-maquette'

export const LIEN_SITE = 'https://la-gabare.fr'
import { urlClic, urlPixel } from '@/lib/suivi-campagne'
export const LIEN_AUDIT = 'https://la-gabare.fr/audit-gratuit.html'

export const objetPresentation = 'site de votre domaine'

export function objetPour(nom?: string | null): string {
  return nom ? `site de ${nom}` : objetPresentation
}

// Message type : la phrase entre crochets est un fait vrai et vérifié sur le domaine, à écrire avant l'envoi.
// La signature d'Alexandre s'ajoute toute seule.
export function messagePresentation(nom?: string | null, phrase?: string | null): string {
  return `Bonjour,

${phrase || (nom ? `[Un fait vrai et précis sur ${nom}.]` : '[Un fait vrai et précis sur le domaine.]')}

Je suis Alexandre, je crée des sites pour des domaines de la Loire uniquement. Si vous le souhaitez, je vous envoie un aperçu de ce que pourrait être le vôtre, fait à partir de ce qui est public. Sans engagement, rien n'est publié.

Voulez-vous que je vous l'envoie ?`
}

// Texte simple : pas de bouton, pas d'en-tête. Le pied de page vient après la signature.
// `suiviToken` : seulement pour un vrai envoi (pas l'aperçu ni le test) ; il ajoute le pixel d'ouverture et fait passer le lien par l'admin.
export function htmlMailPresentation(message: string, suiviToken?: string): string {
  const pied = `<p style="margin:24px 0 0 0;${SANS};font-size:11px;line-height:1.6;color:${C.texte};">Votre adresse figure sur votre site ou dans l’annuaire de votre appellation. Pour ne plus recevoir de message de ma part, répondez « stop ».${suiviToken ? ' Ce message mesure son ouverture (image invisible).' : ''}</p>`
  const lien = suiviToken ? urlClic(suiviToken) : LIEN_AUDIT
  const pixel = suiviToken ? `<img src="${urlPixel(suiviToken)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;">` : ''
  return `<div style="max-width:560px;">${messageEnHtml(message).split(LIEN_AUDIT).join(`<a href="${lien}" style="color:${C.bordeaux};">${LIEN_AUDIT}</a>`)}${MARQUE_SIGNATURE}${pied}${pixel}</div>`
}

const dateLongue = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }) : 'il y a quelques jours'

// Objet sans faux « Re: » : on ne prétend pas répondre à un échange qui n'a pas eu lieu.
export const objetRelance = (nom?: string | null) => (nom ? `votre site, ${nom}` : 'votre site')

// Relances : rien entre crochets (prêtes à partir). Signature d'Alexandre et mention « stop » ajoutées par htmlMailPresentation.
export function messageRelance(numero: 1 | 2, nom?: string | null, envoyeLe?: string | null): string {
  if (numero === 2) return `Bonjour,

Dernier message de ma part : je ne veux pas vous déranger. Si le sujet vous intéresse plus tard, répondez « plus tard » et je repasse au printemps, avant la saison des visites.`
  return `Bonjour,

Je me permets de revenir sur mon message du ${dateLongue(envoyeLe)}. Pour vous donner une idée concrète : je peux vous préparer, gratuitement, un court rapport sur ce que l'on voit de ${nom || 'votre domaine'} sur Google (fiche, site, avis). Il arrive par e-mail en quelques minutes : ${LIEN_AUDIT}

Si ce n'est pas le moment, dites-le-moi simplement.`
}
