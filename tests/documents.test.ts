import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cheminDocument, estCategorie } from '@/lib/documents'

test('chemin : accents et espaces nettoyés, extension gardée', () => {
  assert.equal(cheminDocument('Statuts société (v2).PDF', 'abc'), 'abc/Statuts-societe-v2.pdf')
})

test('chemin : dossier parent ignoré, extensions dangereuses refusées', () => {
  assert.equal(cheminDocument('../../etc/kbis.pdf', 'abc'), 'abc/kbis.pdf')
  assert.equal(cheminDocument('virus.exe', 'abc'), null)
  assert.equal(cheminDocument('page.html', 'abc'), null)
  assert.equal(cheminDocument('sansextension', 'abc'), null)
})

test('catégories connues seulement', () => {
  assert.equal(estCategorie('compta'), true)
  assert.equal(estCategorie('toString'), false)
  assert.equal(estCategorie(3), false)
})
