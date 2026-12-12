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

test('suivi : pixel et lien redirigé seulement avec un jeton, texte du lien inchangé', async () => {
  const { LIEN_AUDIT } = await import('@/lib/mail-presentation')
  const jeton = '11111111-2222-3333-4444-555555555555'
  const sans = htmlMailPresentation(`Voir ${LIEN_AUDIT}`)
  assert.ok(!sans.includes('<img') && sans.includes(`href="${LIEN_AUDIT}"`))
  const avec = htmlMailPresentation(`Voir ${LIEN_AUDIT}`, jeton)
  assert.ok(avec.includes(`/api/public/campagne/o/${jeton}`) && avec.includes(`href="https://admin.la-gabare.fr/api/public/campagne/c/${jeton}"`))
  assert.ok(avec.includes(`>${LIEN_AUDIT}</a>`) && avec.includes('mesure son ouverture'))
})
