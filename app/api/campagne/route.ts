import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { sendMail } from '@/lib/mailer'
import { EMAIL_RE } from '@/lib/mail-maquette'
import { htmlMailPresentation, messagePresentation, messageRelance, objetPour, objetRelance } from '@/lib/mail-presentation'
import { choisirPhrase } from '@/lib/phrase-perso'
import { statsCampagne } from '@/lib/suivi-campagne'
import { LIMITE_JOUR, debutJourneeParis, messageAPersonnaliser, relanceDue, restantAujourdhui } from '@/lib/campagne'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const COLONNES = 'id, nom, appellation, commune, site, email, telephone, indices, statut, envoye_le, erreur, relances, derniere_relance_le, phrase_perso, suivi'

// Plafond commun : premiers mails et relances comptent ensemble.
async function envoyesAujourdhui() {
  const debut = debutJourneeParis().toISOString()
  const compte = (colonne: string) => supabaseAdmin.from('campagne_destinataires').select('id', { count: 'exact', head: true })
    .eq('campagne', 'presentation').gte(colonne, debut)
  const [premiers, relances] = await Promise.all([compte('envoye_le'), compte('derniere_relance_le')])
  return (premiers.count ?? 0) + (relances.count ?? 0)
}

// Liste des destinataires et compteur du jour (protégé par le mot de passe via le middleware).
export async function GET() {
  const { data, error } = await supabaseAdmin.from('campagne_destinataires').select(COLONNES).eq('campagne', 'presentation').order('nom').limit(2000)
  if (error) return NextResponse.json({ error: 'Table de la campagne absente : exécutez sql/campagnes.sql dans Supabase' }, { status: 404 })
  const aujourdhui = await envoyesAujourdhui()
  // Ouvertures et clics : absents tant que sql/campagne_suivi.sql n'est pas exécuté (la page marche sans).
  const { data: evts } = await supabaseAdmin.from('campagne_evenements').select('destinataire_id, type').limit(50000)
  const evenements = (evts ?? []) as { destinataire_id: number; type: 'ouverture' | 'clic' }[]
  const ouverts = new Set(evenements.filter((e) => e.type === 'ouverture').map((e) => e.destinataire_id))
  const clics = new Set(evenements.filter((e) => e.type === 'clic').map((e) => e.destinataire_id))
  const stats = statsCampagne((data ?? []).map((d) => ({ id: d.id, statut: d.statut, suivi: !!d.suivi })), evenements)
  const destinataires = (data ?? []).map((d) => ({ ...d, ouvert: d.suivi && ouverts.has(d.id), clic: d.suivi && clics.has(d.id) }))
  return NextResponse.json({ destinataires, stats, aujourdhui, limite: LIMITE_JOUR, restant: restantAujourdhui(aujourdhui) })
}

// Un destinataire à la fois, en trois temps (aucun envoi groupé automatique) :
//   { action:'proposition', id }                      -> objet + message type à personnaliser
//   { action:'apercu', objet, message }               -> aperçu exact, rien n'est envoyé
//   { action:'test', to, objet, message }             -> un exemplaire à l'adresse indiquée (vous), non compté
//   { action:'envoyer', id, objet, message, confirme:true } -> envoi réel, plafonné par jour
//   { action:'proposition-relance', id }              -> objet + message de la relance due (1 ou 2)
//   { action:'envoyer-relance', id, objet, message, confirme:true } -> relance réelle, même plafond
//   { action:'repondu' | 'rdv', id }                  -> suivi : a répondu / rendez-vous pris (plus de relance)
//   { action:'refus', id }                            -> le domaine ne sera plus jamais contacté
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  const objet = typeof b.objet === 'string' ? b.objet.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : ''
  const message = typeof b.message === 'string' ? b.message.trim().slice(0, 6000) : ''

  if (['refus', 'proposition', 'envoyer', 'proposition-relance', 'envoyer-relance', 'repondu', 'rdv'].includes(b.action)) {
    if (!Number.isInteger(b.id)) return NextResponse.json({ error: 'id invalide' }, { status: 400 })
  }

  if (b.action === 'refus') {
    const { error } = await supabaseAdmin.from('campagne_destinataires').update({ statut: 'refus' }).eq('id', b.id)
    return error ? NextResponse.json({ error: 'Mise à jour impossible' }, { status: 500 }) : NextResponse.json({ ok: true })
  }

  if (b.action === 'repondu' || b.action === 'rdv') {
    const { error } = await supabaseAdmin.from('campagne_destinataires').update({ statut: b.action === 'rdv' ? 'rdv' : 'a_repondu' })
      .eq('id', b.id).in('statut', ['envoye', 'a_repondu', 'rdv'])
    return error ? NextResponse.json({ error: 'Mise à jour impossible' }, { status: 500 }) : NextResponse.json({ ok: true })
  }

  if (b.action === 'proposition-relance') {
    const { data: d } = await supabaseAdmin.from('campagne_destinataires').select('nom, statut, envoye_le, relances, derniere_relance_le').eq('id', b.id).single()
    if (!d) return NextResponse.json({ error: 'Destinataire introuvable' }, { status: 404 })
    const n = relanceDue(d)
    if (!n) return NextResponse.json({ error: 'Aucune relance à envoyer pour ce domaine pour l\'instant' }, { status: 409 })
    return NextResponse.json({ objet: objetRelance(d.nom), message: messageRelance(n, d.nom, d.envoye_le), numero: n })
  }

  if (b.action === 'envoyer-relance') {
    if (b.confirme !== true || !objet || !message) return NextResponse.json({ error: 'Objet, message et confirmation obligatoires' }, { status: 400 })
    if (messageAPersonnaliser(message)) return NextResponse.json({ error: 'Remplacez ou supprimez la phrase entre crochets avant d\'envoyer' }, { status: 400 })
    if (restantAujourdhui(await envoyesAujourdhui()) === 0) return NextResponse.json({ error: `Plafond du jour atteint (${LIMITE_JOUR} mails). Reprenez demain.` }, { status: 429 })
    const { data: d } = await supabaseAdmin.from('campagne_destinataires').select('statut, envoye_le, relances, derniere_relance_le, email, suivi_token').eq('id', b.id).single()
    if (!d || !relanceDue(d)) return NextResponse.json({ error: 'Cette relance n\'est pas due (réponse, refus, trop tôt ou déjà faite)' }, { status: 409 })
    // Réservation avant l'envoi, conditionnée au compteur actuel : pas de double relance.
    const { data: pris } = await supabaseAdmin.from('campagne_destinataires')
      .update({ relances: d.relances + 1, derniere_relance_le: new Date().toISOString(), suivi: true })
      .eq('id', b.id).eq('statut', 'envoye').eq('relances', d.relances).select('id').maybeSingle()
    if (!pris) return NextResponse.json({ error: 'Relance déjà faite ou statut modifié' }, { status: 409 })
    try {
      await sendMail(d.email, objet, htmlMailPresentation(message, d.suivi_token), { replyTo: process.env.SMTP_USER })
    } catch (e) {
      console.error('relance campagne', b.id, e)
      await supabaseAdmin.from('campagne_destinataires').update({ relances: d.relances, derniere_relance_le: d.derniere_relance_le }).eq('id', b.id)
      return NextResponse.json({ error: 'Envoi impossible : le mail n\'est pas parti' }, { status: 502 })
    }
    return NextResponse.json({ ok: true })
  }

  if (b.action === 'proposition') {
    const { data: d } = await supabaseAdmin.from('campagne_destinataires').select('nom, appellation, commune, site, indices, phrase_perso').eq('id', b.id).single()
    if (!d) return NextResponse.json({ error: 'Destinataire introuvable' }, { status: 404 })
    // Phrase tirée des faits de l'audit, à relire : sans fait exploitable, les crochets restent et l'envoi est bloqué.
    const gen = choisirPhrase(d)
    return NextResponse.json({ objet: objetPour(d.nom), message: messagePresentation(d.nom, gen?.phrase), phrase: gen?.origine ?? 'aucune' })
  }

  if (!objet || !message) return NextResponse.json({ error: 'Objet et message obligatoires' }, { status: 400 })

  if (b.action === 'apercu') return NextResponse.json({ apercu: htmlMailPresentation(message) })

  if (b.action === 'test') {
    const to = typeof b.to === 'string' ? b.to.trim() : ''
    if (!EMAIL_RE.test(to)) return NextResponse.json({ error: 'Adresse e-mail invalide' }, { status: 400 })
    try { await sendMail(to, `[TEST] ${objet}`, htmlMailPresentation(message), { replyTo: process.env.SMTP_USER }) }
    catch (e) { console.error('test campagne', e); return NextResponse.json({ error: 'Envoi du test impossible' }, { status: 502 }) }
    return NextResponse.json({ ok: true })
  }

  if (b.action !== 'envoyer' || b.confirme !== true) return NextResponse.json({ error: 'Action invalide' }, { status: 400 })
  if (messageAPersonnaliser(message)) return NextResponse.json({ error: 'Remplacez ou supprimez la phrase entre crochets avant d\'envoyer' }, { status: 400 })
  if (restantAujourdhui(await envoyesAujourdhui()) === 0) return NextResponse.json({ error: `Plafond du jour atteint (${LIMITE_JOUR} mails). Reprenez demain.` }, { status: 429 })

  // Réservation avant l'envoi : un double clic ou deux onglets ne peuvent pas écrire deux fois au même domaine.
  const { data: pris } = await supabaseAdmin.from('campagne_destinataires')
    .update({ statut: 'envoye', envoye_le: new Date().toISOString(), erreur: null, suivi: true })
    .eq('id', b.id).in('statut', ['a_contacter', 'erreur']).select('id, email, suivi_token').maybeSingle()
  if (!pris) return NextResponse.json({ error: 'Ce domaine a déjà été contacté ou a refusé' }, { status: 409 })
  try {
    await sendMail(pris.email, objet, htmlMailPresentation(message, pris.suivi_token), { replyTo: process.env.SMTP_USER })
  } catch (e) {
    console.error('envoi campagne', pris.id, e)
    await supabaseAdmin.from('campagne_destinataires').update({ statut: 'erreur', envoye_le: null, erreur: 'Envoi impossible' }).eq('id', pris.id)
    return NextResponse.json({ error: 'Envoi impossible : le mail n\'est pas parti' }, { status: 502 })
  }
  return NextResponse.json({ ok: true })
}
