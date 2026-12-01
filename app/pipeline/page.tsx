'use client'

import { useEffect, useState } from 'react'
import { fetchAdminData } from '@/lib/admin-data'
import Link from 'next/link'
import { Search } from 'lucide-react'
import FicheTexte from '@/components/FicheTexte'
import MaquetteApercu from '@/components/MaquetteApercu'
import ConvertirProspect from '@/components/ConvertirProspect'
import EnvoyerMaquette from '@/components/EnvoyerMaquette'
import { STADES, ETAPES_PUSH, LABELS_STADE as labels, peutDevenirClient, type Stade } from '@/lib/prospects-hm'

type Lead = { id: number; domaine?: string; nom?: string; statut?: string; type_demande?: string; created_at?: string; prospect_id?: number | null }
type Prospect = {
  id: number; slug: string; nom: string; appellation?: string; commune?: string; site_etat?: string
  stade: Stade; resume?: string; fiche?: string; brouillon_email?: string; dossier?: string; maquette_url?: string
}

export default function Pipeline() {
  const [prospects, setProspects] = useState<Prospect[]>([])
  const [leads, setLeads] = useState<Lead[]>([])
  const [fiches, setFiches] = useState<{ id: number; prospect_id?: number | null }[]>([])
  const [ouvert, setOuvert] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [recherche, setRecherche] = useState('')
  const [filtre, setFiltre] = useState<Stade | 'tous'>('tous')

  const charger = async () => {
    setProspects(await fetchAdminData<Prospect>('prospects_hm', { order_column: 'updated_at', order_asc: 'false' }))
    setLeads(await fetchAdminData<Lead>('leads'))
    setFiches(await fetchAdminData<{ id: number; prospect_id?: number | null }>('clients'))
    setLoading(false)
  }
  useEffect(() => { charger() }, [])

  const changerStade = async (id: number, stade: Stade) => {
    await fetch('/api/prospects', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, stade }) })
    charger()
  }

  if (loading) return <div className="container-dashboard"><p className="empty">Chargement…</p></div>

  // « A répondu » (ancien stade) est regroupé avec « Contacté »
  const etape = (p: Prospect): Stade => (p.stade === 'repondu' ? 'contacte' : p.stade)
  const q = recherche.trim().toLowerCase()
  const trouve = (p: Prospect) => !q || [p.nom, p.appellation, p.commune].some((v) => v?.toLowerCase().includes(q))
  // Un domaine devenu client quitte le Pipeline : il se suit dans Clients (pas de doublon)
  const devenusClients = prospects.filter((p) => p.stade === 'client')
  const visibles = prospects.filter((p) => p.stade !== 'client' && trouve(p) && (filtre === 'tous' || etape(p) === filtre))
  const compte = (s: Stade) => prospects.filter((p) => etape(p) === s).length
  const abandonnes = prospects.filter((p) => p.stade === 'abandonne')
  const nbDemandes = leads.filter((l) => l.statut !== 'archive' && (l.statut || 'reception') !== 'client').length

  return (
    <div className="container-dashboard">
      <h1 className="page-title">Pipeline</h1>
      <p className="page-sub mb-5">
        Les domaines que nous démarchons : recherche, maquette, prise de contact, puis devis. Rien n&apos;est envoyé sans votre accord.
        {nbDemandes > 0 && <> Les vignerons qui vous ont écrit sont dans <Link href="/leads" className="text-wine font-semibold underline">Demandes ({nbDemandes})</Link>.</>}
      </p>
          {prospects.length === 0 && <div className="card empty">Aucun prospect déposé pour l&apos;instant.</div>}
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-mute)]" />
              <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un domaine, une commune…" className="w-full border pl-9 pr-3 py-2 text-sm" />
            </div>
            {(['tous', ...ETAPES_PUSH.filter((x) => x !== 'abandonne' && x !== 'client')] as (Stade | 'tous')[]).map((x) => (
              <button
                key={x}
                onClick={() => setFiltre(x)}
                className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition ${filtre === x ? 'bg-wine text-white border-wine' : 'bg-white text-[var(--ink-soft)] border-[var(--line)] hover:border-wine'}`}
              >
                {x === 'tous' ? 'Tous' : labels[x]} <span className="opacity-70">{x === 'tous' ? prospects.length - abandonnes.length - devenusClients.length : compte(x)}</span>
              </button>
            ))}
          </div>
          {prospects.length > 0 && visibles.length === 0 && <div className="card empty">Aucun domaine ne correspond à cette recherche.</div>}
          <div className="space-y-6">
            {ETAPES_PUSH.map((s) => {
              const liste = visibles.filter((p) => etape(p) === s)
              if (liste.length === 0) return null
              return (
                <div key={s}>
                  <h2 className="section-title mb-2">{labels[s]} <span className="badge badge-neutral ml-1">{liste.length}</span></h2>
                  <div className="card !p-2 divide-y divide-[var(--line)]">
                    {liste.map((p) => (
                      <div key={p.id} className="p-3">
                        <div className="flex flex-wrap justify-between items-center gap-2 cursor-pointer" onClick={() => setOuvert(ouvert === p.id ? null : p.id)}>
                          <div>
                            <Link href={`/domaines/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-wine hover:underline">{p.nom}</Link>
                            <p className="text-xs text-[var(--ink-mute)]">{[p.appellation, p.commune, p.site_etat && `site : ${p.site_etat}`].filter(Boolean).join(' · ')}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            {p.maquette_url && (
                              <a href={p.maquette_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="btn-ghost !py-1 !px-2">Voir la maquette</a>
                            )}
                            {p.maquette_url && p.stade !== 'client' && p.stade !== 'abandonne' && <EnvoyerMaquette prospect={p} onEnvoye={charger} />}
                            {peutDevenirClient(p.stade) && <ConvertirProspect prospect={p} />}
                            {p.stade === 'lead' && (() => {
                              const f = fiches.find((x) => x.prospect_id === p.id)
                              return f ? <Link href={`/clients/${f.id}?devis=1`} onClick={(e) => e.stopPropagation()} className="btn-secondary !py-1 !px-3 !text-xs">Voir le devis</Link> : null
                            })()}
                          </div>
                        </div>
                        {ouvert === p.id && (
                          <div className="mt-3 text-sm space-y-3">
                            {p.resume && <p className="whitespace-pre-wrap">{p.resume}</p>}
                            <MaquetteApercu url={p.maquette_url} />
                            {p.fiche && <div className="bg-gray-50 p-3 rounded max-h-96 overflow-y-auto"><FicheTexte texte={p.fiche} /></div>}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <Link href={`/domaines/${p.id}`} className="text-wine font-semibold">Ouvrir la fiche complète →</Link>
                              <label className="text-xs text-[var(--ink-mute)] flex items-center gap-2">
                                Corriger l&apos;étape à la main
                                <select value={p.stade} onChange={(e) => changerStade(p.id, e.target.value as Stade)} className="px-2 py-1 border text-sm">
                                  {STADES.filter((x) => x !== 'repondu' || p.stade === 'repondu').map((x) => <option key={x} value={x}>{labels[x]}</option>)}
                                </select>
                              </label>
                            </div>
                            {p.brouillon_email && (
                              <div>
                                <p className="font-semibold">Brouillon de message (non envoyé)</p>
                                <pre className="whitespace-pre-wrap bg-gray-50 p-3 rounded text-xs">{p.brouillon_email}</pre>
                              </div>
                            )}
                            {p.dossier && <p className="text-xs text-gray-500">Dossier Harness Maxxing : {p.dossier}</p>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
            {devenusClients.length > 0 && (
              <p className="text-sm text-[var(--ink-soft)]">
                {devenusClients.length} domaine{devenusClients.length > 1 ? 's sont devenus' : ' est devenu'} client : <Link href="/clients" className="text-wine font-semibold underline">voir dans Clients</Link>
              </p>
            )}
            {abandonnes.length > 0 && (
              <p className="text-xs text-gray-500">Abandonnés ({abandonnes.length}) : {abandonnes.map((p) => (
                <Link key={p.id} href={`/domaines/${p.id}`} className="text-wine underline mr-2">{p.nom}</Link>
              ))}</p>
            )}
          </div>
    </div>
  )
}
