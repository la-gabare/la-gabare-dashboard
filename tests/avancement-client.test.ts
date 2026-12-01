import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avancementClient } from '@/lib/avancement-client'

const etats = (d: Parameters<typeof avancementClient>[0]) => avancementClient(d).map((e) => e.etat[0]).join('')

test('fiche « devis en cours » sans devis : tout commence', () => {
  assert.equal(etats({ client: { statut: 'devis' }, devis: [], echeances: [] }), 'eaaaaa')
})

test('devis envoyé, pas encore accepté', () => {
  assert.equal(etats({ client: { statut: 'devis' }, devis: [{ statut: 'envoye', accepte_at: null }], echeances: [] }), 'feaaaa')
})

test('devis accepté, acompte pas payé', () => {
  const echeances = [{ ordre: 1, statut: 'envoye' }, { ordre: 2, statut: 'a_venir' }]
  assert.equal(etats({ client: { statut: 'en_attente_paiement' }, devis: [{ statut: 'accepte', accepte_at: '2026-11-30' }], echeances }), 'ffeaaa')
})

test('acompte payé, maquette envoyée : on attend la validation', () => {
  const r = avancementClient({
    client: { statut: 'actif', maquette_statut: 'a_valider' },
    devis: [{ statut: 'accepte', accepte_at: '2026-11-30' }],
    echeances: [{ ordre: 1, statut: 'paye' }, { ordre: 2, statut: 'a_venir' }, { ordre: 3, statut: 'annule' }],
  })
  assert.equal(r.map((e) => e.etat[0]).join(''), 'fffeaa')
  assert.equal(r[2].detail, '1/2 paiements')
  assert.match(r[3].detail || '', /en attente/)
})

test('site en ligne, tout payé, abonnement lancé : tout est fait', () => {
  assert.equal(etats({
    client: { statut: 'actif', maquette_statut: 'validee', mis_en_ligne_at: '2026-12-01', date_debut_abonnement: '2026-12-01' },
    devis: [{ statut: 'accepte', accepte_at: '2026-11-01' }],
    echeances: [{ ordre: 1, statut: 'paye' }, { ordre: 2, statut: 'paye' }],
  }), 'ffffff')
})
