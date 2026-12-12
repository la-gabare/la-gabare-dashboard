import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estRobot, evenementRobot, pourcent, statsCampagne, TOKEN_RE } from '@/lib/suivi-campagne'

test('stats : distincts par domaine, seulement les mails suivis, réponses sur les envoyés', () => {
  const dests = [
    { id: 1, statut: 'envoye', suivi: true }, { id: 2, statut: 'envoye', suivi: true }, { id: 3, statut: 'a_repondu', suivi: false },
    { id: 4, statut: 'rdv', suivi: true }, { id: 5, statut: 'refus', suivi: true }, { id: 6, statut: 'a_contacter', suivi: false },
  ]
  const evts = [
    { destinataire_id: 1, type: 'ouverture' as const }, { destinataire_id: 1, type: 'ouverture' as const }, { destinataire_id: 1, type: 'clic' as const },
    { destinataire_id: 3, type: 'ouverture' as const }, { destinataire_id: 5, type: 'ouverture' as const },
  ]
  assert.deepEqual(statsCampagne(dests, evts), { envoyes: 4, suivis: 3, ouverts: 1, clics: 1, reponses: 2, rdv: 1, refus: 1 })
})

test('pourcent : arrondi, tiret sans base', () => {
  assert.equal(pourcent(1, 3), '33 %')
  assert.equal(pourcent(0, 0), '–')
})

test('robots : agents d\'antivirus et envoi de moins d\'une minute écartés', () => {
  assert.ok(estRobot('Mozilla/5.0 (compatible; Googlebot/2.1)') && estRobot('Microsoft Office Safelinks') && !estRobot('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'))
  assert.ok(evenementRobot(new Date(Date.now() - 20_000).toISOString()))
  assert.ok(!evenementRobot(new Date(Date.now() - 600_000).toISOString()) && !evenementRobot(null))
})

test('jeton : un identifiant au format uuid', () => {
  assert.ok(TOKEN_RE.test('11111111-2222-3333-4444-555555555555') && !TOKEN_RE.test('pas-un-jeton'))
})
