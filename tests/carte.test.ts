import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decaler, nomCommune } from '@/lib/carte'

test('nom de commune nettoyé', () => {
  assert.equal(nomCommune('Vouvray (37)'), 'Vouvray')
  assert.equal(nomCommune('37210 Vouvray'), 'Vouvray')
  assert.equal(nomCommune('Saint-Nicolas-de-Bourgueil, Indre-et-Loire'), 'Saint-Nicolas-de-Bourgueil')
})

test('décalage : seul = inchangé, plusieurs = points distincts et proches', () => {
  assert.deepEqual(decaler(47, 0.5, 0, 1), [47, 0.5])
  const pts = [0, 1, 2].map((i) => decaler(47, 0.5, i, 3))
  assert.equal(new Set(pts.map((p) => p.join())).size, 3)
  for (const [la, ln] of pts) assert.ok(Math.abs(la - 47) < 0.01 && Math.abs(ln - 0.5) < 0.01)
})
