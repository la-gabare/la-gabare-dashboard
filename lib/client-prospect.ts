// Un domaine n'existe qu'une fois : quand un client est créé, le prospect du même domaine (Pipeline)
// lui est rattaché et passe au stade « client », ce qui le retire du Pipeline.
// Exception : une fiche « devis » (devis demandé, pas encore client) laisse le prospect dans le Pipeline
// au stade « Devis en cours » ; il ne devient client qu'à l'acceptation du devis (devenirClient).

export const STATUT_DEVIS = 'devis'
import { supabaseAdmin } from '@/lib/supabase-admin'

// « DOMAINE DES N’AIGLES » et « Domaine des N'Aigles » donnent la même clé
export function cleDomaine(nom: string | null | undefined): string {
  return (nom || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, ' ')
    .replace(/\b(domaine|chateau|clos|gaec|earl|scea|sarl|sas|maison|vignoble|vignobles|les|le|la|de|des|du|d|et)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

type ProspectLeger = { id: number; nom: string; stade: string }

// Le prospect à rattacher : même clé de nom, pas déjà client ni abandonné ; null si aucun ou si ambigu
export function trouverProspect(nomClient: string, prospects: ProspectLeger[]): ProspectLeger | null {
  const cle = cleDomaine(nomClient)
  if (!cle) return null
  const candidats = prospects.filter((p) => p.stade !== 'client' && p.stade !== 'abandonne' && cleDomaine(p.nom) === cle)
  return candidats.length === 1 ? candidats[0] : null
}

// Rattache un client à son prospect (choisi, ou retrouvé par le nom) et sort le prospect du Pipeline
export async function rattacherProspect(client: { id: number; nom_domaine: string; prospect_id?: number | null; statut?: string | null }) {
  const devisSeul = client.statut === STATUT_DEVIS
  let prospectId = client.prospect_id ?? null
  if (!prospectId) {
    const { data } = await supabaseAdmin.from('prospects_hm').select('id, nom, stade')
    const p = trouverProspect(client.nom_domaine, data || [])
    if (!p) return null
    prospectId = p.id
    await supabaseAdmin.from('clients').update({ prospect_id: prospectId }).eq('id', client.id)
  }
  await supabaseAdmin.from('prospects_hm').update({ stade: devisSeul ? 'lead' : 'client' }).eq('id', prospectId)
  await supabaseAdmin.from('evenements').insert({
    prospect_id: prospectId, type: devisSeul ? 'devis' : 'lead',
    titre: devisSeul ? `Devis préparé (fiche n° ${client.id})` : `Devenu client (fiche client n° ${client.id})`,
  })
  return prospectId
}

// Devis accepté : la fiche « devis » devient un vrai client (en attente du paiement) et le prospect quitte le Pipeline
export async function devenirClient(clientId: number) {
  const { data: c } = await supabaseAdmin.from('clients').update({ statut: 'en_attente_paiement' })
    .eq('id', clientId).eq('statut', STATUT_DEVIS).select('id, nom_domaine, prospect_id, statut').maybeSingle()
  if (c) await rattacherProspect(c)
  return !!c
}
