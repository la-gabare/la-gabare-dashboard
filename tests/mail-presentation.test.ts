import { test } from 'node:test'
import assert from 'node:assert/strict'
import { htmlMailPresentation, messagePresentation, objetPour } from '@/lib/mail-presentation'
import { messageAPersonnaliser } from '@/lib/campagne'

test('message type : à la première personne, une question, sans prix ni « nous »', () => {
  const m = messagePresentation('Domaine X')
  assert.ok(m.includes('Je suis Alexandre') && m.includes('[Un fait vrai et précis sur Domaine X.]'))
  assert.ok(m.trim().endsWith('?'))
  assert.ok(!/€|pack|abonnement|Louis|\bnous\b/i.test(m))
  assert.ok(messageAPersonnaliser(m))
})

test('objet : nom du domaine', () => {
  assert.equal(objetPour('Domaine X'), 'site de Domaine X')
  assert.equal(objetPour(null), 'site de votre domaine')
})

test('mail : texte simple sans bouton, mention stop après la signature, texte échappé', () => {
  const html = htmlMailPresentation('Bonjour <b>x</b>')
  assert.ok(!/<a |bouton/i.test(html))
  assert.ok(html.includes('« stop »') && html.includes('&lt;b&gt;x&lt;/b&gt;'))
  assert.ok(html.indexOf('gabare:signature') < html.indexOf('« stop »'))
})
