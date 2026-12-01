// Statuts d'une fiche client, dans l'ordre du parcours (affichage : pages Clients, fiche, modification)
export const STATUTS_CLIENT = ['devis', 'en_attente_paiement', 'actif', 'inactif'] as const

export const LIBELLE_STATUT_CLIENT: Record<string, string> = {
  devis: 'Devis en cours (pas encore client)',
  en_attente_paiement: 'En attente du paiement',
  actif: 'Actif',
  inactif: 'Inactif',
}

export const BADGE_STATUT_CLIENT: Record<string, string> = {
  devis: 'badge-info', en_attente_paiement: 'badge-warning', actif: 'badge-success', inactif: 'badge-neutral',
}

export const libelleStatut = (s?: string | null) => (s && LIBELLE_STATUT_CLIENT[s]) || s || '—'
