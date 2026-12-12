import 'server-only'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { TOKEN_RE, estRobot, evenementRobot } from '@/lib/suivi-campagne'

// Enregistre une ouverture ou un clic. Ne lève jamais d'erreur : le pixel et la redirection doivent toujours répondre.
export async function enregistrerEvenement(token: string, type: 'ouverture' | 'clic', agent: string | null) {
  try {
    if (!TOKEN_RE.test(token) || estRobot(agent)) return
    const { data: d } = await supabaseAdmin.from('campagne_destinataires').select('id, envoye_le, derniere_relance_le').eq('suivi_token', token).maybeSingle()
    if (!d) return
    const dernier = [d.envoye_le, d.derniere_relance_le].filter(Boolean).sort().pop()
    if (evenementRobot(dernier)) return
    await supabaseAdmin.from('campagne_evenements').insert({ destinataire_id: d.id, type, agent: (agent || '').slice(0, 200) })
  } catch (e) {
    console.warn('suivi campagne', e instanceof Error ? e.message : e)
  }
}
