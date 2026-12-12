'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { relanceDue } from '@/lib/campagne'
import { pourcent, type Stats } from '@/lib/suivi-campagne'
import { faitsDomaine, phraseValide } from '@/lib/phrase-perso'

interface Dest { id: number; nom: string; appellation: string | null; commune: string | null; site: string | null; email: string; telephone: string | null; indices: string | null; statut: 'a_contacter' | 'envoye' | 'refus' | 'erreur' | 'a_repondu' | 'rdv'; envoye_le: string | null; erreur: string | null; relances: number; derniere_relance_le: string | null; phrase_perso: string | null; ouvert?: boolean; clic?: boolean }
interface Etat { destinataires: Dest[]; stats?: Stats; aujourdhui: number; limite: number; restant: number }

const LIBELLE = { a_contacter: 'À contacter', envoye: 'Envoyé', refus: 'Refus', erreur: 'Erreur', a_repondu: 'A répondu', rdv: 'Rendez-vous' } as const

async function appel(corps: object) {
  const r = await fetch('/api/campagne', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
  const j = await r.json().catch(() => ({}))
  return r.ok ? { j } : { erreur: (j.error as string) || 'Erreur' }
}

const suiviTexte = (d: Dest) => d.envoye_le
  ? `${new Date(d.envoye_le).toLocaleDateString('fr-FR')}${d.relances > 0 ? ` · relance ${d.relances} le ${new Date(d.derniere_relance_le!).toLocaleDateString('fr-FR')}` : ''}`
  : ''

function Actions({ d, onEcrire, onSuivi, onRefus }: { d: Dest; onEcrire: (relance: boolean) => void; onSuivi: (a: 'repondu' | 'rdv') => void; onRefus: () => void }) {
  const btn = 'text-sm px-3 py-2 rounded min-h-[44px] md:min-h-0 md:text-xs md:px-2 md:py-1'
  return (
    <>
      {(d.statut === 'a_contacter' || d.statut === 'erreur') && <button onClick={() => onEcrire(false)} className={`${btn} bg-wine text-white font-semibold`}>Écrire</button>}
      {relanceDue(d) !== null && <button onClick={() => onEcrire(true)} className={`${btn} bg-wine text-white font-semibold`}>Relance {relanceDue(d)}</button>}
      {d.statut === 'envoye' && <button onClick={() => onSuivi('repondu')} className={`${btn} border`}>A répondu</button>}
      {(d.statut === 'envoye' || d.statut === 'a_repondu') && <button onClick={() => onSuivi('rdv')} className={`${btn} border`}>Rdv</button>}
      {d.statut !== 'refus' && <button onClick={onRefus} className={`${btn} border`}>Refus</button>}
    </>
  )
}

export default function CampagnePage() {
  const [etat, setEtat] = useState<Etat | null>(null)
  const [erreur, setErreur] = useState('')
  const [filtre, setFiltre] = useState<'a_contacter' | 'a_relancer' | 'envoye' | 'a_repondu' | 'refus' | 'tous'>('a_contacter')
  const [recherche, setRecherche] = useState('')
  const [ouvert, setOuvert] = useState<{ d: Dest; relance: boolean } | null>(null)
  const [chaine, setChaine] = useState<number[] | null>(null)
  const [message, setMessage] = useState('')

  const charger = useCallback(async () => {
    const r = await fetch('/api/campagne')
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setErreur(j.error || 'Erreur'); return null }
    setErreur(''); setEtat(j)
    return j as Etat
  }, [])
  useEffect(() => { charger() }, [charger])

  const correspond = (d: Dest, f: typeof filtre) =>
    f === 'tous' || d.statut === f || (f === 'a_contacter' && d.statut === 'erreur') || (f === 'a_relancer' && relanceDue(d) !== null) || (f === 'a_repondu' && d.statut === 'rdv')
  const liste = useMemo(() => (etat?.destinataires ?? []).filter((d) =>
    correspond(d, filtre) &&
    (!recherche || `${d.nom} ${d.commune} ${d.appellation}`.toLowerCase().includes(recherche.toLowerCase()))), [etat, filtre, recherche])

  // Un domaine peut être enchaîné s'il a une phrase prête (ou un constat d'audit) ; une relance due l'est toujours.
  const enchainable = (d: Dest) => filtre === 'a_relancer'
    ? relanceDue(d) !== null
    : (d.statut === 'a_contacter' || d.statut === 'erreur') && (phraseValide((d.phrase_perso || '').trim()) || faitsDomaine(d).length > 0)
  const file = useMemo(() => liste.filter(enchainable).map((d) => d.id), [liste, filtre]) // eslint-disable-line react-hooks/exhaustive-deps

  const ouvrir = (d: Dest) => setOuvert({ d, relance: filtre === 'a_relancer' })
  const demarrer = () => {
    const d = liste.find((x) => x.id === file[0])
    if (!d) return
    setMessage(''); setChaine(file.slice(1)); ouvrir(d)
  }
  // Après un envoi ou un « passer » : on recharge l'état puis on ouvre le suivant (jamais d'envoi automatique).
  const avancer = async () => {
    const j = await charger()
    const reste = chaine ?? []
    if (!j || !reste.length) { setOuvert(null); setChaine(null); setMessage('Enchaînement terminé.'); return }
    if (j.restant <= 0) { setOuvert(null); setChaine(null); setMessage('Plafond du jour atteint : l\'enchaînement s\'arrête, il reprendra demain.'); return }
    const d = j.destinataires.find((x) => x.id === reste[0])
    setChaine(reste.slice(1))
    if (d) setOuvert({ d, relance: relanceDue(d) !== null && d.statut !== 'a_contacter' && d.statut !== 'erreur' }); else { setOuvert(null); setChaine(null) }
  }

  const suivi = async (d: Dest, action: 'repondu' | 'rdv') => {
    const r = await appel({ action, id: d.id })
    if (r.erreur) setErreur(r.erreur); else charger()
  }

  const refuser = async (d: Dest) => {
    if (!confirm(`Marquer ${d.nom} comme refus ? Il ne sera plus jamais contacté.`)) return
    const r = await appel({ action: 'refus', id: d.id })
    if (r.erreur) setErreur(r.erreur); else charger()
  }

  return (
    <div className="p-3 md:p-6 space-y-4">
      <div>
        <h1 className="page-title">Campagne de présentation</h1>
        <p className="page-sub">Prospection par e-mail de domaines qui ne nous connaissent pas encore (ce n&apos;est pas la newsletter). Un mail à la fois, relu et validé par vous.</p>
      </div>
      {erreur && <p className="text-red-600">{erreur}</p>}
      {etat && (
        <>
          <div className="space-y-2 text-sm">
            <span className="inline-block px-3 py-1 rounded bg-gray-100">Aujourd&apos;hui : <b>{etat.aujourdhui}</b> / {etat.limite} (reste {etat.restant})</span>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 md:mx-0 md:px-0 md:flex-wrap">
              {(['a_contacter', 'a_relancer', 'envoye', 'a_repondu', 'refus', 'tous'] as const).map((f) => (
                <button key={f} onClick={() => setFiltre(f)} className={`shrink-0 whitespace-nowrap px-3 py-2 md:py-1 rounded border ${filtre === f ? 'bg-wine text-white' : ''}`}>
                  {f === 'tous' ? 'Tous' : f === 'a_relancer' ? 'À relancer' : LIBELLE[f]} ({etat.destinataires.filter((d) => correspond(d, f)).length})
                </button>
              ))}
            </div>
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher" className="w-full md:w-72 px-3 py-2 border rounded" />
            {(filtre === 'a_contacter' || filtre === 'a_relancer') && file.length > 0 && etat.restant > 0 && (
              <button onClick={demarrer} className="w-full md:w-auto px-4 py-3 md:py-2 rounded bg-wine text-white font-semibold">Enchaîner les envois ({Math.min(file.length, etat.restant)} à relire et valider un par un)</button>
            )}
            {message && <p className="text-green-700">{message}</p>}
          </div>
          {etat.stats && <Statistiques s={etat.stats} />}
          <div className="md:hidden space-y-3">
            {liste.map((d) => (
              <div key={d.id} className="border rounded-lg p-3 space-y-2 bg-white">
                <div className="flex justify-between gap-2 items-start">
                  <b className="text-base leading-tight">{d.nom}</b>
                  <span className="shrink-0 text-xs px-2 py-1 rounded bg-gray-100">{LIBELLE[d.statut]}</span>
                </div>
                <p className="text-sm text-gray-600">{[d.commune, d.appellation].filter(Boolean).join(' · ')}</p>
                <p className="text-sm text-gray-500 break-all">{d.email}{d.site && <> · <a href={d.site} target="_blank" rel="noreferrer" className="text-wine underline">site</a></>}</p>
                {suiviTexte(d) && <p className="text-xs text-gray-500">{suiviTexte(d)}<Pastilles d={d} /></p>}
                {d.indices && <p className="text-xs text-gray-500 line-clamp-3">{d.indices}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Actions d={d} onEcrire={(r) => { setChaine(null); setMessage(''); setOuvert({ d, relance: r }) }} onSuivi={(a) => suivi(d, a)} onRefus={() => refuser(d)} />
                </div>
              </div>
            ))}
            {!liste.length && <p className="p-4 text-center text-gray-500">Aucun destinataire.</p>}
          </div>
          <div className="hidden md:block overflow-x-auto border rounded">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left"><tr><th className="p-2">Domaine</th><th className="p-2">Appellation</th><th className="p-2">Indices</th><th className="p-2">Statut</th><th className="p-2"></th></tr></thead>
              <tbody>
                {liste.map((d) => (
                  <tr key={d.id} className="border-t align-top">
                    <td className="p-2"><b>{d.nom}</b><br /><span className="text-gray-500">{d.commune} · {d.email}</span>{d.site && <><br /><a href={d.site} target="_blank" rel="noreferrer" className="text-wine underline">site</a></>}</td>
                    <td className="p-2">{d.appellation}</td>
                    <td className="p-2 text-xs text-gray-600 max-w-xs">{d.indices}</td>
                    <td className="p-2">{LIBELLE[d.statut]}{d.envoye_le && <><br /><span className="text-xs text-gray-500">{new Date(d.envoye_le).toLocaleDateString('fr-FR')}{d.relances > 0 && ` · relance ${d.relances} le ${new Date(d.derniere_relance_le!).toLocaleDateString('fr-FR')}`}<Pastilles d={d} /></span></>}</td>
                    <td className="p-2 whitespace-nowrap space-x-2"><Actions d={d} onEcrire={(r) => { setChaine(null); setMessage(''); setOuvert({ d, relance: r }) }} onSuivi={(a) => suivi(d, a)} onRefus={() => refuser(d)} /></td>
                  </tr>
                ))}
                {!liste.length && <tr><td colSpan={5} className="p-4 text-center text-gray-500">Aucun destinataire.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
      {ouvert && etat && <Redaction key={ouvert.d.id} d={ouvert.d} relance={ouvert.relance} restant={etat.restant} suite={chaine ? { reste: chaine.length, avancer } : undefined} onFermer={() => { setOuvert(null); setChaine(null); charger() }} />}
    </div>
  )
}

function Pastilles({ d }: { d: Dest }) {
  return <>{d.ouvert && <span className="ml-2 text-green-700">● ouvert</span>}{d.clic && <span className="ml-2 text-blue-700">● clic</span>}</>
}

function Statistiques({ s }: { s: Stats }) {
  const carte = (titre: string, valeur: string, detail: string) => (
    <div className="border rounded-lg p-3 bg-white"><p className="text-xs text-gray-500">{titre}</p><p className="text-xl font-bold">{valeur}</p><p className="text-xs text-gray-500">{detail}</p></div>
  )
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
        {carte('Envoyés', String(s.envoyes), `${s.suivis} avec suivi`)}
        {carte('Ouvertures', pourcent(s.ouverts, s.suivis), `${s.ouverts} sur ${s.suivis}`)}
        {carte('Clics', pourcent(s.clics, s.suivis), `${s.clics} sur ${s.suivis}`)}
        {carte('Réponses', pourcent(s.reponses, s.envoyes), `${s.reponses} sur ${s.envoyes}`)}
        {carte('Rendez-vous', pourcent(s.rdv, s.envoyes), `${s.rdv} sur ${s.envoyes}`)}
        {carte('Refus', pourcent(s.refus, s.envoyes), `${s.refus} sur ${s.envoyes}`)}
      </div>
      <p className="text-xs text-gray-500">Ouvertures et clics sont indicatifs : Apple Mail peut compter une ouverture à la place du lecteur, certains logiciels bloquent l&apos;image. Seuls les mails partis depuis l&apos;activation du suivi sont mesurés. Le premier mail ne contient pas de lien : les clics viennent des relances.</p>
    </div>
  )
}

function Redaction({ d, relance, restant, suite, onFermer }: { d: Dest; relance: boolean; restant: number; suite?: { reste: number; avancer: () => void }; onFermer: () => void }) {
  const [etape, setEtape] = useState<'redaction' | 'apercu' | 'envoye'>('redaction')
  const [objet, setObjet] = useState('')
  const [message, setMessage] = useState('')
  const [apercu, setApercu] = useState('')
  const [moi, setMoi] = useState('')
  const [info, setInfo] = useState('')
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [phrase, setPhrase] = useState('')

  useEffect(() => { appel({ action: relance ? 'proposition-relance' : 'proposition', id: d.id }).then((r) => { if (r.j) { setObjet(r.j.objet); setMessage(r.j.message); setPhrase(r.j.phrase || '') } else setErreur(r.erreur!) }) }, [d.id, relance])

  const lancer = async (corps: object, suite: (j: Record<string, string>) => void) => {
    setOccupe(true); setErreur(''); setInfo('')
    const r = await appel(corps)
    setOccupe(false)
    if (r.erreur) setErreur(r.erreur); else suite(r.j)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-stretch md:items-center justify-center md:p-4">
      <div className="bg-white md:rounded-lg w-full max-w-3xl h-full md:h-auto md:max-h-[92vh] overflow-y-auto p-4 md:p-5 space-y-3 text-base md:text-sm">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-bold">{relance ? 'Relance' : 'Présentation'} pour {d.nom}</h3>
          <button onClick={onFermer} className="text-gray-500 text-xl leading-none" aria-label="Fermer">×</button>
        </div>
        <p className="text-gray-500">À : {d.email} · Il reste {restant} envoi(s) aujourd&apos;hui.</p>

        {etape === 'redaction' && (
          <>
            <label className="block"><span className="font-semibold">Objet</span>
              <input value={objet} onChange={(e) => setObjet(e.target.value)} className="w-full px-3 py-2 border rounded mt-1 text-base md:text-sm" /></label>
            <label className="block"><span className="font-semibold">Message</span>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={12} className="w-full px-3 py-2 border rounded mt-1 text-base md:text-sm" /></label>
            <p className="text-xs text-gray-500">{phrase === 'claude' ? 'La phrase d\'accroche a été rédigée par Claude d\'après le site du domaine ou ce que l\'audit a relevé : relisez-la et vérifiez-la sur le site avant d\'envoyer. ' : phrase === 'secours' ? 'La phrase d\'accroche vient d\'un modèle fixe, tiré de l\'audit : vérifiez-la sur le site avant d\'envoyer. ' : phrase === 'aucune' ? 'L\'audit n\'a rien relevé de précis sur ce domaine : remplacez la phrase entre crochets par un fait vrai (ouvrez son site ou cherchez-le sur Google). ' : ''}La mention « stop » et votre signature sont ajoutés automatiquement.</p>
            {erreur && <p className="text-red-600">{erreur}</p>}
            <div className="flex flex-col-reverse md:flex-row gap-2 md:justify-end [&>button]:min-h-[44px] md:[&>button]:min-h-0">
              <button onClick={onFermer} className="px-3 py-2 border rounded">{suite ? 'Arrêter' : 'Annuler'}</button>
              {suite && <button onClick={suite.avancer} className="px-3 py-2 border rounded">Passer ce domaine</button>}
              <button onClick={() => lancer({ action: 'apercu', objet, message }, (j) => { setApercu(j.apercu); setEtape('apercu') })} disabled={occupe || !objet || !message} className="px-3 py-2 bg-wine text-white rounded disabled:opacity-50">Voir l&apos;aperçu</button>
            </div>
          </>
        )}

        {etape === 'apercu' && (
          <>
            <p className="text-gray-500"><b>Rien n&apos;est parti.</b> Objet : {objet}</p>
            <iframe title="Aperçu du mail" srcDoc={apercu} sandbox="" className="w-full h-[55vh] md:h-[50vh] border rounded bg-gray-100" />
            <div className="flex flex-col md:flex-row gap-2 md:items-center">
              <input type="email" value={moi} onChange={(e) => setMoi(e.target.value)} placeholder="Votre adresse pour un test" className="flex-1 px-3 py-2 border rounded text-base md:text-sm" />
              <button onClick={() => lancer({ action: 'test', to: moi, objet, message }, () => setInfo(`Test envoyé à ${moi}`))} disabled={occupe || !moi} className="px-3 py-2 border rounded disabled:opacity-50">M&apos;envoyer un test</button>
            </div>
            {info && <p className="text-green-700">{info}</p>}
            {erreur && <p className="text-red-600">{erreur}</p>}
            <div className="flex flex-col-reverse md:flex-row gap-2 md:justify-end [&>button]:min-h-[44px] md:[&>button]:min-h-0">
              <button onClick={() => setEtape('redaction')} className="px-3 py-2 border rounded">Modifier</button>
              <button onClick={() => lancer({ action: relance ? 'envoyer-relance' : 'envoyer', id: d.id, objet, message, confirme: true }, () => setEtape('envoye'))} disabled={occupe} className="px-3 py-2 bg-wine text-white rounded disabled:opacity-50">{occupe ? 'Envoi…' : `Valider et envoyer à ${d.email}`}</button>
            </div>
          </>
        )}

        {etape === 'envoye' && (
          <>
            <p>✅ Mail envoyé à {d.email}.</p>
            <div className="flex flex-col-reverse md:flex-row gap-2 md:justify-end [&>button]:min-h-[44px] md:[&>button]:min-h-0">
              <button onClick={onFermer} className="px-3 py-2 border rounded">{suite ? 'Arrêter' : 'Fermer'}</button>
              {suite && <button onClick={suite.avancer} className="px-3 py-2 bg-wine text-white rounded font-semibold">{suite.reste > 0 ? `Mail suivant (reste ${suite.reste})` : 'Terminer'}</button>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
