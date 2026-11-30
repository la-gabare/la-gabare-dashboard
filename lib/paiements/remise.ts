// Remise commerciale d'un devis : une ligne du devis au montant négatif (aucun changement de base).
// Fonctions pures, sans accès base, testables.
import type { LigneDevis } from '@/lib/paiements/devis'

export const REMISE_LIBELLE_DEFAUT = 'Remise'

export interface ResultatRemise { ligne: LigneDevis | null; erreur?: string }

// Pourcentage affiché en français : au plus 2 décimales, virgule (12,5 ; 10)
export function formaterPct(pct: number): string {
  return String(Math.round(pct * 100) / 100).replace('.', ',')
}

// nom + montant en euros HT (positif) et/ou pourcentage libre (0-100 du total des lignes positives) → ligne négative ;
// null si pas de remise. Le MONTANT fait foi s'il est donné (le pourcentage ne sert alors qu'au libellé) ;
// sans montant, le montant est calculé depuis le pourcentage (arrondi au centime).
// Le montant est plafonné au total des lignes positives moins 1 € ; erreur si le total deviendrait ≤ 0.
export function ligneRemise(lignes: LigneDevis[], nom: unknown, montantEuros: unknown, pctLibre?: unknown): ResultatRemise {
  const positif = lignes.filter((l) => l.montant_ht_cents > 0).reduce((s, l) => s + l.montant_ht_cents, 0)
  const pct = Math.min(Math.abs(Number(pctLibre) || 0), 100)
  let montant = Math.round(Math.abs(Number(montantEuros) || 0) * 100)
  if (!montant && pct) montant = Math.round((positif * pct) / 100)
  if (!montant) return { ligne: null }
  const plafond = positif - 100
  if (plafond <= 0) return { ligne: null, erreur: 'Le total du devis doit rester supérieur à 0 € après la remise.' }
  const cents = Math.min(montant, plafond)
  const base = String(nom ?? '').trim().slice(0, 120) || REMISE_LIBELLE_DEFAUT
  const libelle = pct ? `${base} (${formaterPct(pct)} %)` : base
  return { ligne: { libelle, montant_ht_cents: -cents } }
}

// Lignes du devis + éventuelle ligne de remise
export function construireLignes(lignes: LigneDevis[], nom: unknown, montantEuros: unknown, pctLibre?: unknown): { lignes: LigneDevis[]; erreur?: string } {
  const base = lignes.filter((l) => l.libelle && l.montant_ht_cents > 0)
  const r = ligneRemise(base, nom, montantEuros, pctLibre)
  if (r.erreur) return { lignes: base, erreur: r.erreur }
  return { lignes: r.ligne ? [...base, r.ligne] : base }
}
