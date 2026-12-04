'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchAdminData } from '@/lib/admin-data'
import { ETAPES_PUSH, LABELS_STADE as labels, type Stade } from '@/lib/prospects-hm'
import { COULEURS_STADE, decaler, nomCommune } from '@/lib/carte'
import FicheTexte from '@/components/FicheTexte'
import type { Point } from '@/components/CarteProspects'

const Carte = dynamic(() => import('@/components/CarteProspects'), { ssr: false, loading: () => <div className="h-[60vh] lg:h-[75vh] grid place-items-center text-[var(--ink-mute)]">Chargement de la carte…</div> })

type Prospect = { id: number; nom: string; appellation?: string; commune?: string; site_etat?: string; stade: Stade; resume?: string; fiche?: string; brouillon_email?: string; maquette_url?: string }
type Coord = { lat: number; lng: number } | null

const CLE = 'carte-communes-v1'

export default function CartePage() {
  const [prospects, setProspects] = useState<Prospect[]>([])
  const [coords, setCoords] = useState<Record<string, Coord>>({})
  const [chargement, setChargement] = useState(true)
  const [selection, setSelection] = useState<number | null>(null)
  const [filtre, setFiltre] = useState<Stade | 'tous'>('tous')

  useEffect(() => {
    let annule = false
    ;(async () => {
      const liste = (await fetchAdminData<Prospect>('prospects_hm', { order_column: 'nom' })).filter((p) => p.stade !== 'client' && p.stade !== 'abandonne')
      if (annule) return
      setProspects(liste)
      setChargement(false)
      // Position de chaque commune : annuaire officiel des communes (geo.api.gouv.fr), mémorisée dans ce navigateur
      let memo: Record<string, Coord> = {}
      try { memo = JSON.parse(localStorage.getItem(CLE) || '{}') } catch { /* mémoire illisible : on repart de zéro */ }
      setCoords({ ...memo })
      const noms = Array.from(new Set(liste.map((p) => nomCommune(p.commune || '')).filter((n) => n && !(n in memo))))
      for (const n of noms) {
        if (annule) return
        try {
          const r = await fetch(`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(n)}&fields=centre&boost=population&limit=1`)
          const j = r.ok ? await r.json() : null
          const c = j?.[0]?.centre?.coordinates
          memo[n] = c ? { lat: c[1], lng: c[0] } : null
        } catch { continue }
        setCoords({ ...memo })
      }
      try { localStorage.setItem(CLE, JSON.stringify(memo)) } catch { /* stockage plein : sans conséquence */ }
    })()
    return () => { annule = true }
  }, [])

  const visibles = useMemo(() => prospects.filter((p) => filtre === 'tous' || (p.stade === 'repondu' ? 'contacte' : p.stade) === filtre), [prospects, filtre])

  const { points, sansPosition } = useMemo(() => {
    const parCommune: Record<string, Prospect[]> = {}
    const sans: Prospect[] = []
    for (const p of visibles) {
      const n = nomCommune(p.commune || '')
      if (n && coords[n]) (parCommune[n] ||= []).push(p)
      else sans.push(p)
    }
    const pts: Point[] = []
    for (const [n, liste] of Object.entries(parCommune)) {
      const c = coords[n]!
      liste.forEach((p, i) => { const [lat, lng] = decaler(c.lat, c.lng, i, liste.length); pts.push({ id: p.id, nom: p.nom, lat, lng, couleur: COULEURS_STADE[p.stade] }) })
    }
    return { points: pts, sansPosition: sans }
  }, [visibles, coords])

  const choisir = useCallback((id: number) => setSelection(id), [])
  const fiche = prospects.find((p) => p.id === selection)
  const compte = (s: Stade) => prospects.filter((p) => (p.stade === 'repondu' ? 'contacte' : p.stade) === s).length

  return (
    <div className="container-dashboard">
      <h1 className="page-title">Carte des prospects</h1>
      <p className="page-sub mb-4">Où sont les domaines que nous démarchons. Cliquez sur un point pour voir sa fiche. La position est celle de la commune (pas l&apos;adresse exacte).</p>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {(['tous', ...ETAPES_PUSH.filter((x) => x !== 'abandonne' && x !== 'client')] as (Stade | 'tous')[]).map((x) => (
          <button key={x} onClick={() => setFiltre(x)}
            className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition flex items-center gap-2 ${filtre === x ? 'bg-wine text-white border-wine' : 'bg-white text-[var(--ink-soft)] border-[var(--line)] hover:border-wine'}`}>
            {x !== 'tous' && <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COULEURS_STADE[x] }} />}
            {x === 'tous' ? 'Tous' : labels[x]} <span className="opacity-70">{x === 'tous' ? prospects.length : compte(x)}</span>
          </button>
        ))}
      </div>

      {chargement ? <p className="empty">Chargement…</p> : (
        <div className="grid lg:grid-cols-[1fr_380px] gap-4">
          <Carte points={points} selection={selection} onChoisir={choisir} />
          <div className="card max-h-[75vh] overflow-y-auto">
            {fiche ? (
              <div className="space-y-3 text-sm">
                <div>
                  <h2 className="font-semibold text-base">{fiche.nom}</h2>
                  <p className="text-xs text-[var(--ink-mute)]">{[fiche.appellation, fiche.commune, fiche.site_etat && `site : ${fiche.site_etat}`].filter(Boolean).join(' · ')}</p>
                  <span className="badge badge-neutral mt-1">{labels[fiche.stade]}</span>
                </div>
                {fiche.resume && <p className="whitespace-pre-wrap">{fiche.resume}</p>}
                {fiche.fiche && <div className="bg-gray-50 p-3 rounded max-h-72 overflow-y-auto"><FicheTexte texte={fiche.fiche} /></div>}
                {fiche.brouillon_email && (
                  <div><p className="font-semibold">Brouillon de message (non envoyé)</p><pre className="whitespace-pre-wrap bg-gray-50 p-3 rounded text-xs">{fiche.brouillon_email}</pre></div>
                )}
                <div className="flex flex-wrap gap-3">
                  <Link href={`/domaines/${fiche.id}`} className="text-wine font-semibold">Ouvrir la fiche complète →</Link>
                  {fiche.maquette_url && <a href={fiche.maquette_url} target="_blank" rel="noopener noreferrer" className="text-wine font-semibold">Voir la maquette</a>}
                </div>
              </div>
            ) : (
              <p className="text-[var(--ink-mute)] text-sm">Cliquez sur un point de la carte pour afficher la fiche du domaine.</p>
            )}
            {sansPosition.length > 0 && (
              <div className="mt-5 pt-3 border-t border-[var(--line)] text-xs text-[var(--ink-soft)]">
                <p className="font-semibold mb-1">Sans position sur la carte ({sansPosition.length})</p>
                <p className="mb-2">Commune absente ou introuvable.</p>
                {sansPosition.map((p) => (
                  <button key={p.id} onClick={() => setSelection(p.id)} className="block text-left text-wine hover:underline">{p.nom}{p.commune ? ` (${p.commune})` : ''}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
