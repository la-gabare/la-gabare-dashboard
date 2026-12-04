'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { BUCKET_DOCUMENTS, CATEGORIES_DOCUMENTS, CategorieDocument } from '@/lib/documents'

interface Doc { id: string; nom: string; categorie: CategorieDocument; note: string | null; taille: number | null; created_at: string }

async function appel(corps: object) {
  const r = await fetch('/api/documents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
  const j = await r.json().catch(() => ({}))
  return r.ok ? { j } : { erreur: (j.error as string) || 'Erreur' }
}

const taille = (o: number | null) => (o == null ? '' : o > 1048576 ? `${(o / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1024))} Ko`)

export default function DocumentsPage() {
  const [docs, setDocs] = useState<Doc[]>([])
  const [erreur, setErreur] = useState('')
  const [fichier, setFichier] = useState<File | null>(null)
  const [categorie, setCategorie] = useState<CategorieDocument>('societe')
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [filtre, setFiltre] = useState<'toutes' | CategorieDocument>('toutes')
  const [recherche, setRecherche] = useState('')

  const charger = useCallback(async () => {
    const r = await fetch('/api/documents')
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setErreur(j.error || 'Erreur'); return }
    setErreur(''); setDocs(j.documents)
  }, [])
  useEffect(() => { charger() }, [charger])

  const importer = async () => {
    if (!fichier) return
    setEnvoi(true); setErreur('')
    try {
      const p = await appel({ action: 'preparer', fichier: fichier.name, taille: fichier.size })
      if (p.erreur) throw new Error(p.erreur)
      const { id, chemin, token } = p.j
      const { error } = await supabase.storage.from(BUCKET_DOCUMENTS).uploadToSignedUrl(chemin, token, fichier)
      if (error) throw new Error('Envoi du fichier impossible')
      const e = await appel({ action: 'enregistrer', id, chemin, nom: fichier.name, categorie, note, taille: fichier.size, type: fichier.type })
      if (e.erreur) throw new Error(e.erreur)
      setFichier(null); setNote('')
      await charger()
    } catch (x) {
      setErreur(x instanceof Error ? x.message : 'Erreur')
    }
    setEnvoi(false)
  }

  const ouvrir = async (d: Doc) => {
    const r = await fetch(`/api/documents?telecharger=${d.id}`)
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { setErreur(j.error || 'Erreur'); return }
    window.location.href = j.url
  }

  const supprimer = async (d: Doc) => {
    if (!confirm(`Supprimer définitivement « ${d.nom} » ?`)) return
    const r = await appel({ action: 'supprimer', id: d.id })
    if (r.erreur) setErreur(r.erreur); else charger()
  }

  const liste = useMemo(() => docs.filter((d) =>
    (filtre === 'toutes' || d.categorie === filtre) &&
    (!recherche || `${d.nom} ${d.note ?? ''}`.toLowerCase().includes(recherche.toLowerCase()))), [docs, filtre, recherche])

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="page-title">Documents importants</h1>
        <p className="page-sub">Votre coffre : statuts, Kbis, assurances, contrats, pièces d&apos;identité… Les fichiers sont privés (aucun lien public) et ne s&apos;ouvrent que depuis cet espace, avec votre mot de passe.</p>
      </div>
      {erreur && <p className="text-red-600">{erreur}</p>}

      <div className="card space-y-3">
        <h2 className="font-semibold">Ajouter un document</h2>
        <div className="flex flex-wrap gap-3 items-center">
          <input type="file" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
          <select value={categorie} onChange={(e) => setCategorie(e.target.value as CategorieDocument)}>
            {Object.entries(CATEGORIES_DOCUMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (facultatif) : valable jusqu'au…" className="flex-1 min-w-[200px]" />
          <button className="btn-primary" disabled={!fichier || envoi} onClick={importer}>{envoi ? 'Envoi…' : 'Importer'}</button>
        </div>
        <p className="text-xs text-[var(--ink-mute)]">PDF, images, Word, Excel, texte ou zip — 50 Mo maximum.</p>
      </div>

      <div className="flex flex-wrap gap-3 items-center text-sm">
        <select value={filtre} onChange={(e) => setFiltre(e.target.value as 'toutes' | CategorieDocument)}>
          <option value="toutes">Toutes les catégories ({docs.length})</option>
          {Object.entries(CATEGORIES_DOCUMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher" />
      </div>

      <div className="space-y-2">
        {liste.length === 0 && <p className="text-[var(--ink-mute)]">Aucun document pour l&apos;instant.</p>}
        {liste.map((d) => (
          <div key={d.id} className="card flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[220px]">
              <p className="font-semibold break-all">{d.nom}</p>
              <p className="text-xs text-[var(--ink-mute)]">
                {CATEGORIES_DOCUMENTS[d.categorie] ?? 'Autre'} · {new Date(d.created_at).toLocaleDateString('fr-FR')} · {taille(d.taille)}
                {d.note ? ` · ${d.note}` : ''}
              </p>
            </div>
            <button className="btn-secondary" onClick={() => ouvrir(d)}>Ouvrir</button>
            <button className="btn-ghost" onClick={() => supprimer(d)}>Supprimer</button>
          </div>
        ))}
      </div>
    </div>
  )
}
