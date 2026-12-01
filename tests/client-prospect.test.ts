import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleDomaine, trouverProspect } from '@/lib/client-prospect'

test('même domaine malgré majuscules, accents, apostrophes et « Domaine »', () => {
  assert.equal(cleDomaine('DOMAINE DES N’AIGLES'), cleDomaine("Domaine des N'Aigles"))
  assert.equal(cleDomaine('Château de la Fuye'), cleDomaine('Domaine de la Fuye'))
  assert.notEqual(cleDomaine('Domaine de la Fuye'), cleDomaine('Domaine des Closeaux'))
})

test('prospect retrouvé seulement s\'il est unique et encore dans le Pipeline', () => {
  const ps = [
    { id: 17, nom: 'Peltier Ravineau', stade: 'pret' },
    { id: 2, nom: 'Domaine des Closeaux', stade: 'client' },
    { id: 3, nom: 'Bongard et Fils', stade: 'contacte' }, { id: 4, nom: 'Bongard & Fils', stade: 'pret' },
  ]
  assert.equal(trouverProspect('PELTIER RAVINEAU', ps)?.id, 17)
  assert.equal(trouverProspect('Domaine des Closeaux', ps), null) // déjà client
  assert.equal(trouverProspect('Bongard et fils', ps), null) // ambigu : on ne devine pas
  assert.equal(trouverProspect('Inconnu', ps), null)
})
