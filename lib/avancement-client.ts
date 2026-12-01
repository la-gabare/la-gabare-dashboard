// Barre d'avancement d'un client sur sa fiche : où en est-il du parcours, en 6 étapes ?
// Fonction pure (testée) : elle ne lit que ce que la fiche a déjà chargé.

export type EtatEtape = 'fait' | 'en_cours' | 'a_venir'
export interface EtapeAvancement { cle: string; titre: string; etat: EtatEtape; detail?: string }

export interface DonneesAvancement {
  client: {
    statut?: string | null
    maquette_statut?: string | null
    mis_en_ligne_at?: string | null
    date_debut_abonnement?: string | null
  }
  devis: { statut: string; accepte_at: string | null }[]
  echeances: { ordre: number; statut: string }[]
}

export function avancementClient({ client, devis, echeances }: DonneesAvancement): EtapeAvancement[] {
  const actives = echeances.filter((e) => e.statut !== 'annule').sort((a, b) => a.ordre - b.ordre)
  const payees = actives.filter((e) => e.statut === 'paye').length
  const devisEnvoye = devis.length > 0
  const devisAccepte = devis.some((d) => d.accepte_at || d.statut === 'accepte') || actives.length > 0 || client.statut === 'actif'
  const acompte = payees > 0 || (client.statut === 'actif' && actives.length === 0)
  const maquetteValidee = client.maquette_statut === 'validee'
  const enLigne = Boolean(client.mis_en_ligne_at)
  const toutPaye = actives.length > 0 ? payees === actives.length : enLigne

  const faits = [
    devisEnvoye || devisAccepte,
    devisAccepte,
    acompte,
    maquetteValidee || enLigne,
    enLigne,
    toutPaye && enLigne && Boolean(client.date_debut_abonnement),
  ]
  const titres: [string, string, string | undefined][] = [
    ['devis', 'Devis envoyé', devisEnvoye ? undefined : 'à faire dans « Devis et paiements »'],
    ['accord', 'Devis accepté', undefined],
    ['acompte', 'Acompte payé', actives.length ? `${payees}/${actives.length} paiement${actives.length > 1 ? 's' : ''}` : undefined],
    ['maquette', 'Maquette validée', client.maquette_statut === 'a_valider' ? 'envoyée, en attente du vigneron' : undefined],
    ['en_ligne', 'Site en ligne', undefined],
    ['suivi', 'Suivi mensuel', undefined],
  ]
  // Parcours linéaire : la première étape non faite est « en cours », les suivantes « à venir »
  const premiere = faits.indexOf(false)
  return titres.map(([cle, titre, detail], i) => ({
    cle, titre, detail,
    etat: premiere === -1 || i < premiere ? 'fait' : i === premiere ? 'en_cours' : 'a_venir',
  }))
}

// Phrase « Prochaine étape » de la fiche client, selon l'étape en cours
export const CONSEIL_ETAPE: Record<string, string> = {
  devis: 'préparer et envoyer le devis (onglet Devis et paiements). Ce n\'est pas encore un client : s\'il accepte le devis en ligne, il le devient tout seul.',
  accord: 'attendre que le vigneron accepte le devis en ligne (le lien est dans son mail). Sans nouvelles après quelques jours : l\'appeler, ou renvoyer le devis depuis l\'onglet Devis et paiements.',
  acompte: 'attendre l\'acompte : le lien de paiement est parti avec l\'acceptation, et le client passera « actif » tout seul. Les relances partent automatiquement.',
  maquette: 'fabriquer le site, puis envoyer la maquette au vigneron pour validation (onglet Site).',
  en_ligne: 'mettre le site en ligne, puis le déclarer dans l\'onglet Site : le dernier paiement part tout seul.',
  suivi: 'vérifier que le dernier paiement est arrivé et que l\'accompagnement mensuel a démarré (onglet Devis et paiements).',
}
export const CONSEIL_TOUT_FAIT = 'relire les contenus du mois (onglet Contenu) : le suivi mensuel tourne.'
