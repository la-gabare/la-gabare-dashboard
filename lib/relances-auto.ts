import { lienBrief as lienBriefSigne } from '@/lib/anti-spam'
import 'server-only'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { stripe } from '@/lib/stripe'
import { sendMail } from '@/lib/mailer'
import { envoyerDevis, type Devis } from '@/lib/paiements/devis'
import { finMoisOfferts, ACCOMPAGNEMENT_INCLUS } from '@/lib/paiements/accompagnement-offert'
import { bilanActivite, bilanVide, htmlBilan } from '@/lib/rapport-mensuel'
import { gabaritMail, boutonMail } from '@/lib/mail-cadre'

const JOUR = 24 * 60 * 60 * 1000
const AGENCE = process.env.AGENCE_NOTIF_EMAIL || process.env.SMTP_USER || ''
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const dateFr = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

async function alerteAgence(sujet: string, html: string) {
  if (!AGENCE) return
  await sendMail(AGENCE, sujet, `<div style="font-family:Arial,sans-serif;font-size:14px;">${html}</div>`, { fromName: 'La Gabare — Relances' })
}

// ── Devis non acceptés : J+3, J+7, puis 3 jours avant l'expiration ; l'agence est prévenue à l'expiration ──
export async function relancerDevis() {
  const bilan = { relances: 0, expires: 0, erreurs: 0 }
  const { data } = await supabaseAdmin.from('devis').select('*').eq('statut', 'envoye').not('envoye_at', 'is', null)
  const maintenant = Date.now()
  for (const d of (data || []) as (Devis & { envoye_at: string; relances: number })[]) {
    try {
      const envoye = new Date(d.envoye_at).getTime()
      const expiration = new Date(`${d.validite}T23:59:59`).getTime()
      if (maintenant > expiration) {
        if (d.relances < 9) {
          const { data: c } = await supabaseAdmin.from('clients').select('nom_domaine').eq('id', d.client_id).single()
          await alerteAgence(`Devis expiré sans réponse — ${c?.nom_domaine || d.client_id}`,
            `<p>Le devis ${esc(d.numero)} a expiré sans être accepté, malgré ${d.relances} relance(s) automatique(s). Un appel peut débloquer la situation.</p>
             <p><a href="https://admin.la-gabare.fr/clients/${d.client_id}">Ouvrir la fiche client</a></p>`)
          await supabaseAdmin.from('devis').update({ relances: 9 }).eq('id', d.id)
          bilan.expires++
        }
        continue
      }
      const prochaine =
        d.relances === 0 && maintenant - envoye >= 3 * JOUR ? 1
        : d.relances === 1 && maintenant - envoye >= 7 * JOUR ? 2
        : d.relances === 2 && expiration - maintenant <= 3 * JOUR ? 3
        : 0
      // Pas de relance « dernier rappel » le même jour qu'une autre
      if (!prochaine) continue
      await envoyerDevis(d, prochaine)
      await supabaseAdmin.from('devis').update({ relances: prochaine, derniere_relance_at: new Date().toISOString() }).eq('id', d.id)
      bilan.relances++
    } catch (e) {
      console.error('relance devis', d.id, e)
      bilan.erreurs++
    }
  }
  return bilan
}

// ── Fin des mois offerts : rappels à J-15, J-7, puis pause (jamais d'abonnement automatique) si le client n'a rien confirmé : aucun moyen de paiement n'est enregistré ──
async function aUnAbonnement(customer: string | null) {
  if (!customer) return false
  const { data } = await stripe.subscriptions.list({ customer, status: 'all', limit: 5 })
  return data.some((s) => ['active', 'trialing', 'past_due', 'unpaid'].includes(s.status))
}

// Charte e-mail ; signature automatique (photo) à la place de « L'équipe La Gabare ». Pur, prévisualisable.
export function mailFinOffert(nom: string, formule: string, fin: Date, etape: 'j15' | 'j7' | 'fin', recap = '') {
  const titre = etape === 'fin' ? `${esc(nom)}, votre accompagnement est en pause.` : `${esc(nom)}, vos mois offerts se terminent bientôt.`
  const corps = etape === 'fin'
    ? `Vos mois d'accompagnement ${esc(formule)} offerts avec votre site sont arrivés à leur terme le ${dateFr(fin)}. Comme prévu, l'accompagnement ne se renouvelle pas
       automatiquement : vos articles et publications sont en pause et rien ne vous a été prélevé. Si vous souhaitez le reprendre, confirmez-le depuis votre espace client
       en enregistrant votre carte ou votre IBAN : tout redémarre aussitôt.`
    : `Vos mois d'accompagnement ${esc(formule)} offerts se terminent le <strong style="color:#1A1310;font-weight:600;">${dateFr(fin)}</strong>. Il ne se renouvelle pas automatiquement : à cette date,
       vos articles et publications s'arrêtent d'eux-mêmes, sans aucun prélèvement. Si vous souhaitez continuer, confirmez-le depuis votre espace client en enregistrant votre carte ou votre IBAN.`
  return gabaritMail({
    label: 'Votre accompagnement',
    titre,
    corps: `${recap ? `<p style="margin:0 0 8px 0;font-size:11px;font-weight:600;letter-spacing:2.5px;text-transform:uppercase;color:#B08D57;">Ce que nous avons fait pour vous depuis le début</p>${recap}` : ''}<p style="margin:16px 0 16px 0;">${corps}</p>`,
    bouton: { texte: 'Poursuivre l\'accompagnement &rarr;', lien: 'https://la-gabare.fr/espace-client.html' },
    apresBouton: `<p style="margin:20px 0 0 0;font-size:13px;line-height:1.6;">Dans votre espace client : Paramètres › Abonnement.</p>`,
  })
}

// Premier rappel avant la fin des mois offerts : récapitulatif de tout ce qui a été publié depuis le démarrage
async function recapitulatif(c: { id: number; date_debut_abonnement: string | null; rappel_offert: string | null }, etape: string) {
  if (etape === 'fin' || c.rappel_offert || !c.date_debut_abonnement) return ''
  try {
    const b = await bilanActivite(c.id, new Date(c.date_debut_abonnement), new Date())
    return bilanVide(b) ? '' : htmlBilan(b)
  } catch (e) {
    console.error('récapitulatif mois offerts', c.id, e)
    return ''
  }
}

export async function suivreMoisOfferts() {
  const bilan = { rappels: 0, pauses: 0, erreurs: 0 }
  const { data } = await supabaseAdmin.from('clients')
    .select('id, nom_domaine, email_contact, pack_site, abonnement, statut, date_debut_abonnement, stripe_customer_id, rappel_offert, resiliation_demandee_at, mois_offerts_bonus')
    .eq('statut', 'actif').not('date_debut_abonnement', 'is', null).is('resiliation_demandee_at', null)
  for (const c of data || []) {
    try {
      const inclus = ACCOMPAGNEMENT_INCLUS[String(c.pack_site || '').toLowerCase()]
      const fin = finMoisOfferts(c)
      if (!inclus || !fin || c.rappel_offert === 'fin') continue
      const jours = Math.ceil((fin.getTime() - Date.now()) / JOUR)
      const etape = jours <= 0 ? 'fin' : jours <= 7 ? 'j7' : jours <= 15 ? 'j15' : null
      if (!etape || etape === c.rappel_offert) continue
      if (await aUnAbonnement(c.stripe_customer_id)) {
        await supabaseAdmin.from('clients').update({ rappel_offert: 'fin' }).eq('id', c.id) // moyen de paiement enregistré : plus rien à faire
        continue
      }
      const nomFormule = { village: 'Village', reserve: 'Réserve', grand_cru: 'Grand Cru' }[c.abonnement as string] || inclus.nom
      if (c.email_contact) {
        await sendMail(c.email_contact,
          etape === 'fin' ? `Votre accompagnement est en pause — ${c.nom_domaine}` : `Vos mois offerts se terminent le ${dateFr(fin)} — ${c.nom_domaine}`,
          mailFinOffert(c.nom_domaine, nomFormule, fin, etape, await recapitulatif(c, etape)), { fromName: 'La Gabare', replyTo: AGENCE || undefined })
      }
      if (etape === 'fin') {
        // Plus de plan éditorial tant qu'aucun moyen de paiement n'est enregistré (l'abonnement le réactivera)
        await supabaseAdmin.from('clients').update({ statut: 'inactif', rappel_offert: 'fin' }).eq('id', c.id)
        await alerteAgence(`Fin des mois offerts sans abonnement — ${c.nom_domaine}`,
          `<p>${esc(c.nom_domaine)} n'a pas confirmé la suite à la fin de ses mois offerts (aucun abonnement créé automatiquement) : accompagnement mis en pause (fiche « inactif »).
           Un appel peut aider à le convertir.</p><p><a href="https://admin.la-gabare.fr/clients/${c.id}">Ouvrir la fiche client</a></p>`)
        bilan.pauses++
      } else {
        await supabaseAdmin.from('clients').update({ rappel_offert: etape }).eq('id', c.id)
        bilan.rappels++
      }
    } catch (e) {
      console.error('mois offerts', c.id, e)
      bilan.erreurs++
    }
  }
  return bilan
}

// HTML de la relance d'un lead (charte e-mail) : pur, prévisualisable
export function mailRelanceLead(l: { id: string; nom: string | null; domaine: string | null }) {
  const domaine = esc(l.domaine || 'votre domaine')
  return gabaritMail({
    label: 'Petite relance',
    titre: `Bonjour ${esc(l.nom || '')},`,
    corps: `<p style="margin:0 0 16px 0;">Nous n'avons pas eu de retour concernant votre demande pour <strong style="color:#1A1310;font-weight:600;">${domaine}</strong>. Est-ce toujours d'actualité ?</p>
<p style="margin:0 0 8px 0;">Si oui, choisissez l'option qui vous convient :</p>`,
    bouton: { texte: 'Réserver un appel &rarr;', lien: 'https://cal.com/la-gabare/appel-decouverte-la-gabare' },
    apresBouton: boutonMail('Compléter le formulaire &rarr;', lienBriefSigne(l.id), { secondaire: true, marge: '12px 0 0 0' }),
  })
}

// ── Leads sans réponse : une relance 5 jours après le premier mail (remplace le workflow n8n « 06 Relance leads ») ──
export async function relancerLeads() {
  const bilan = { relances: 0, erreurs: 0 }
  const limite = new Date(Date.now() - 5 * JOUR).toISOString()
  const { data } = await supabaseAdmin.from('leads')
    .select('id, nom, email, domaine').eq('statut', 'mail_envoye').lt('mail_envoye_at', limite)
  for (const l of (data || []) as { id: string; nom: string | null; email: string | null; domaine: string | null }[]) {
    if (!l.email) continue
    try {
      const html = mailRelanceLead(l)
      await sendMail(l.email, `Toujours intéressé par ${l.domaine || 'votre projet'} ?`, html)
      await supabaseAdmin.from('leads').update({ statut: 'relance' }).eq('id', l.id)
      bilan.relances++
    } catch (err) {
      bilan.erreurs++
      console.error('relance lead', l.id, err)
    }
  }
  return bilan
}
