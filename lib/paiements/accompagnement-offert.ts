import 'server-only'
import { gabaritMail } from '@/lib/mail-cadre'
import { stripe } from '@/lib/stripe'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { sendMail } from '@/lib/mailer'
import { clientStripe } from '@/lib/paiements/echeancier'
import { lancerPlanEditorial } from '@/lib/plan-editorial'
import { notifier } from '@/lib/notifier'

// Mois d'accompagnement inclus avec chaque pack (offres de la-gabare.fr)
export const ACCOMPAGNEMENT_INCLUS: Record<string, { formule: string; nom: string; mois: number }> = {
  essentiel: { formule: 'village', nom: 'Village', mois: 3 },
  pro: { formule: 'reserve', nom: 'Réserve', mois: 3 },
  premium: { formule: 'grand_cru', nom: 'Grand Cru', mois: 3 },
}
const PRIX_HT: Record<string, number> = { village: 150, reserve: 350, grand_cru: 550 }
const TVA_PCT = Number(process.env.AGENCE_TVA_TAUX ?? 20)
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const dateFr = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

// À la mise en ligne : l'accompagnement offert démarre (plan éditorial tout de suite). Rien ne se renouvelle tout seul
// (règle du 2026-11-30) : aucun abonnement Stripe n'est créé ici et aucun moyen de paiement n'est demandé. À la fin des
// mois offerts l'accompagnement se met en pause ; l'abonnement payant ne démarre que si le client le confirme lui-même
// (espace client, action « enregistrer_paiement »).
export async function demarrerAccompagnementOffert(clientId: number) {
  const { data: c } = await supabaseAdmin.from('clients')
    .select('id, nom_domaine, email_contact, stripe_customer_id, pack_site, abonnement, date_debut_abonnement, statut, mois_offerts_bonus')
    .eq('id', clientId).single()
  const inclus = ACCOMPAGNEMENT_INCLUS[String(c?.pack_site || '').toLowerCase()]
  if (!c || !inclus || c.date_debut_abonnement) return null // déjà abonné : rien à offrir de plus

  const moisOfferts = inclus.mois + (c.mois_offerts_bonus || 0) // + mois offert par le parrainage
  const finOffert = new Date()
  finOffert.setMonth(finOffert.getMonth() + moisOfferts)
  // Le client garde sa formule si elle est supérieure à celle incluse ; sinon formule du pack
  const formule = c.abonnement && PRIX_HT[c.abonnement] > PRIX_HT[inclus.formule] ? c.abonnement : inclus.formule
  const lienClient = `https://admin.la-gabare.fr/clients/${c.id}`
  // Mise en ligne avant l'acompte réglé : on prévient l'agence, sans bloquer
  const { data: versements } = await supabaseAdmin.from('echeances').select('statut').eq('client_id', c.id).neq('statut', 'annule')
  if (versements?.length && !versements.some((v) => v.statut === 'paye')) {
    await notifier({ titre: `Mise en ligne sans aucun versement reçu — ${c.nom_domaine}`, corps: 'Les mois offerts démarrent quand même : vérifiez le paiement.', niveau: 'warning', url: lienClient })
  }
  const { error: errMaj } = await supabaseAdmin.from('clients').update({
    abonnement: formule, statut: 'actif', date_debut_abonnement: new Date().toISOString().slice(0, 10),
  }).eq('id', c.id)
  if (errMaj) throw new Error(`mois offerts : fiche non mise à jour (${errMaj.message})`)
  await lancerPlanEditorial(c.id, 'accompagnement-offert')

  if (!c.email_contact) {
    await notifier({ titre: `Mois offerts démarrés, mail non envoyé — ${c.nom_domaine}`, corps: "Le client n'a pas d'adresse e-mail.", niveau: 'warning', url: lienClient })
    return { formule, fin_offert: finOffert.toISOString(), lien: null }
  }
  try {
    await sendMail(c.email_contact, `Votre accompagnement ${inclus.nom} offert démarre — ${c.nom_domaine}`,
      mailAccompagnementOffert({ nomDomaine: c.nom_domaine, moisOfferts, nomInclus: inclus.nom, fin: finOffert }),
      { fromName: 'La Gabare' })
  } catch (e) {
    console.error('mois offerts: mail non envoyé', c.id, e)
    await notifier({ titre: `Mois offerts démarrés, mail non envoyé — ${c.nom_domaine}`, corps: e instanceof Error ? e.message : 'erreur', niveau: 'warning', url: lienClient })
  }
  return { formule, fin_offert: finOffert.toISOString(), lien: null }
}

// HTML du mail « accompagnement offert » (charte e-mail) : pur, prévisualisable
export function mailAccompagnementOffert(o: { nomDomaine: string; moisOfferts: number; nomInclus: string; fin: Date }) {
  return gabaritMail({
    label: 'Votre accompagnement',
    titre: `${esc(o.nomDomaine)}, votre accompagnement démarre.`,
    corps: `<p style="margin:0 0 16px 0;">Bonjour,</p>
<p style="margin:0 0 16px 0;">Votre site est en ligne et, comme prévu dans votre pack, vos <strong style="color:#1A1310;font-weight:600;">${o.moisOfferts} mois d'accompagnement ${esc(o.nomInclus)}</strong> commencent aujourd'hui :
articles, publications et suivi de votre présence en ligne. Votre premier plan éditorial est en préparation.</p>
<p style="margin:0 0 16px 0;"><strong style="color:#1A1310;font-weight:600;">Rien n'est à faire ni à payer :</strong> l'accompagnement s'arrête de lui-même le ${dateFr(o.fin)}, sans renouvellement automatique
et sans prélèvement. Si vous souhaitez le poursuivre ensuite, vous nous le confirmez par écrit depuis votre espace client (Paramètres › Abonnement) ; l'abonnement payant suit alors nos conditions générales (engagement initial de 12 mois, mois offerts compris).</p>`,
  })
}

// Fin des mois offerts d'un client (date de début d'abonnement + mois inclus dans son pack), ou null
export function finMoisOfferts(c: { pack_site?: string | null; date_debut_abonnement?: string | null; mois_offerts_bonus?: number | null }) {
  const inclus = ACCOMPAGNEMENT_INCLUS[String(c.pack_site || '').toLowerCase()]
  if (!inclus || !c.date_debut_abonnement) return null
  const fin = new Date(c.date_debut_abonnement)
  fin.setMonth(fin.getMonth() + inclus.mois + (c.mois_offerts_bonus || 0))
  return fin
}

// Page Stripe d'abonnement (carte ou SEPA), ouverte UNIQUEMENT à la demande du client (confirmation écrite) ; sans prélèvement avant `debutFacturation` si la date est future
export async function sessionAbonnement(
  c: { id: number; nom_domaine: string; email_contact: string | null; stripe_customer_id: string | null },
  formule: string,
  debutFacturation: Date | null,
) {
  const customer = await clientStripe(c)
  const montantCents = Math.round(PRIX_HT[formule] * (1 + TVA_PCT / 100) * 100)
  const nomFormule = { village: 'Village', reserve: 'Réserve', grand_cru: 'Grand Cru' }[formule] || formule
  const essai = debutFacturation && debutFacturation.getTime() > Date.now() + 48 * 60 * 60 * 1000
  const params = {
    mode: 'subscription' as const,
    customer,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'eur', unit_amount: montantCents, recurring: { interval: 'month' as const },
        product_data: { name: `La Gabare — ${nomFormule} — ${c.nom_domaine}` },
      },
    }],
    subscription_data: {
      ...(essai ? { trial_end: Math.floor(debutFacturation!.getTime() / 1000) } : {}),
      metadata: { client_id: String(c.id), formule },
    },
    payment_method_collection: 'always' as const,
    metadata: { client_id: String(c.id) },
    success_url: 'https://la-gabare.fr/merci-paiement.html',
    cancel_url: 'https://la-gabare.fr/espace-client.html',
  }
  let session
  try {
    session = await stripe.checkout.sessions.create({ ...params, payment_method_types: ['card', 'sepa_debit'] })
  } catch {
    session = await stripe.checkout.sessions.create({ ...params, payment_method_types: ['card'] })
  }
  return { url: session.url, montantCents, nomFormule }
}
