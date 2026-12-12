import { test } from 'node:test'
import assert from 'node:assert/strict'
import { faitsDomaine, phraseSecours, phraseValide, choisirPhrase } from '@/lib/phrase-perso'
import { messagePresentation } from '@/lib/mail-presentation'
import { messageAPersonnaliser } from '@/lib/campagne'

test('faits : sans site, en panne, http seul, boutique non détectée', () => {
  assert.deepEqual(faitsDomaine({ nom: 'A', site: '', indices: 'pas de site déclaré' }), ['sans_site'])
  assert.deepEqual(faitsDomaine({ nom: 'A', site: 'http://a.fr', indices: 'site non joignable au contrôle' }), ['site_inaccessible'])
  assert.deepEqual(faitsDomaine({ nom: 'A', site: 'http://a.fr', indices: 'site : présent, http seulement, adapté mobile, boutique en ligne : non détectée' }), ['http_seul', 'pas_de_boutique'])
})

test('faits : « non vérifié » ou site correct = aucun fait, donc pas de phrase', () => {
  assert.deepEqual(faitsDomaine({ nom: 'A', site: 'https://a.fr', indices: 'https, mobile : non vérifié, boutique en ligne : non vérifiée' }), [])
  assert.equal(phraseSecours({ nom: 'A', site: 'https://a.fr', indices: 'https, adapté mobile' }), null)
})

test('phrase de secours : valide, avec appellation si connue', () => {
  const p = phraseSecours({ nom: 'A', appellation: 'Vouvray', site: '', indices: '' })!
  assert.ok(phraseValide(p) && p.includes('Vouvray'))
})

test('phrase du brouillon : celle de Claude si valide, sinon secours, sinon rien (crochets conservés)', () => {
  const ok = 'Je n\'ai pas trouvé de site à votre nom, ce qui doit vous faire perdre des visiteurs.'
  assert.deepEqual(choisirPhrase({ nom: 'A', site: '', indices: '', phrase_perso: ok }), { phrase: ok, origine: 'claude' })
  assert.equal(choisirPhrase({ nom: 'A', site: '', indices: '', phrase_perso: '[à compléter]' })?.origine, 'secours')
  assert.equal(choisirPhrase({ nom: 'A', site: '', indices: '' })?.origine, 'secours')
  assert.equal(choisirPhrase({ nom: 'A', site: 'https://a.fr', indices: 'adapté mobile' }), null)
  assert.ok(messageAPersonnaliser(messagePresentation('A', null)))
  assert.ok(!messageAPersonnaliser(messagePresentation('A', 'Je n\'ai pas trouvé de site à votre nom.')))
})

test('phraseValide : rejette crochets, retours à la ligne, trop court ou trop long', () => {
  assert.ok(!phraseValide('[à compléter pour ce domaine]') && !phraseValide('court') && !phraseValide('x'.repeat(400)) && !phraseValide('ligne un\nligne deux xxxxxxxxxxxxx'))
})
