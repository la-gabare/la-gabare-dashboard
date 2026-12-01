'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Sparkles } from 'lucide-react'
import { fetchAdminData } from '@/lib/admin-data'
import { Tache, Client, PlanGeneration } from '@/lib/types'
import type { ElementADecider } from '@/lib/a-decider'

const prioriteBadge: Record<string, string> = {
  basse: 'badge-info',
  normale: 'badge-warning',
  haute: 'badge-danger',
}

const typeLabels: Record<ElementADecider['type'], string> = {
  lead: 'Lead', devis: 'Devis', echeance: 'Paiement', texte: 'Contenu', tache: 'Tâche', prospect: 'Prospect',
}

export default function Home() {
  const [counts, setCounts] = useState({
    leads: 0,
    clients: 0,
    articlesEnAttente: 0,
    postsEnAttente: 0,
  })
  const [aDecider, setADecider] = useState<ElementADecider[]>([])
  const [taches, setTaches] = useState<Tache[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [clientsSansPlan, setClientsSansPlan] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)

  const fetchTaches = async () => {
    const data = await fetchAdminData<Tache>('taches', { order_column: 'created_at', order_asc: 'false' })
    setTaches(data.filter((t) => t.statut !== 'terminee'))
  }

  useEffect(() => {
    const fetchCounts = async () => {
      const [leads, clientsRes, articles, posts, plansRes] = await Promise.all([
        fetchAdminData('leads'),
        fetchAdminData<Client>('clients', { eq_column: 'statut', eq_value: 'actif' }),
        fetchAdminData('articles', { eq_column: 'status', eq_value: 'brouillon' }),
        fetchAdminData('posts', { eq_column: 'status', eq_value: 'brouillon' }),
        fetchAdminData<PlanGeneration>('plans_generation'),
      ])

      setCounts({
        leads: leads.length,
        clients: clientsRes.length,
        articlesEnAttente: articles.length,
        postsEnAttente: posts.length,
      })
      setClients(clientsRes)
      const clientIdsAvecPlan = new Set(plansRes.map((p) => p.client_id))
      setClientsSansPlan(clientsRes.filter((c) => !clientIdsAvecPlan.has(c.id)))
      setLoading(false)
    }

    fetchCounts()
    fetchTaches()
    fetch('/api/a-decider').then((r) => (r.ok ? r.json() : [])).then(setADecider).catch(() => {})
  }, [])

  const updateStatut = async (id: number, statut: string) => {
    await fetch('/api/taches', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, statut }),
    })
    fetchTaches()
  }

  const clientName = (id?: number) => (id ? clients.find((c) => c.id === id)?.nom_domaine : null)

  if (loading) {
    return <div className="container-dashboard"><p className="empty">Chargement…</p></div>
  }

  const prochaine = aDecider[0]
  const reste = aDecider.slice(1)

  const etapes = [
    { n: 1, titre: 'Trouver', texte: 'Un domaine à démarcher', href: '/pipeline' },
    { n: 2, titre: 'Répondre', texte: 'Un vigneron nous écrit', href: '/leads', badge: counts.leads },
    { n: 3, titre: 'Signer', texte: 'Devis et paiement', href: '/clients' },
    { n: 4, titre: 'Fabriquer', texte: 'Site, maquette, mise en ligne', href: '/clients' },
    { n: 5, titre: 'Accompagner', texte: 'Articles, posts, newsletters', href: '/contenu', badge: counts.articlesEnAttente + counts.postsEnAttente },
  ]

  const stats = [
    { label: 'Demandes reçues', value: counts.leads, href: '/leads' },
    { label: 'Clients actifs', value: counts.clients, href: '/clients' },
    { label: 'Articles à valider', value: counts.articlesEnAttente, href: '/contenu' },
    { label: 'Posts à valider', value: counts.postsEnAttente, href: '/contenu' },
  ]

  return (
    <div className="container-dashboard">
      <div className="page-head">
        <div>
          <p className="text-sm font-semibold text-wine capitalize">
            {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="page-title">Aujourd&apos;hui</h1>
          <p className="page-sub">Tout ce qui demande une action, dans l&apos;ordre. Commencez par la première carte.</p>
        </div>
        <Link href="/guide" className="btn-secondary">Comment ça marche ?</Link>
      </div>

      {/* La prochaine chose à faire, en grand : on n'a jamais à chercher par où commencer */}
      {prochaine ? (
        <Link
          href={prochaine.lien}
          className="block rounded-2xl p-6 mb-6 text-white shadow-md transition hover:shadow-lg"
          style={{ background: 'linear-gradient(135deg, #722f37 0%, #8e3b45 100%)' }}
        >
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/80">
            <Sparkles size={14} /> Votre prochaine action · {typeLabels[prochaine.type]}
          </p>
          <p className="text-xl md:text-2xl font-bold mt-2">{prochaine.titre}</p>
          <p className="text-white/85 text-sm mt-1">{prochaine.detail}</p>
          <span className="inline-flex items-center gap-2 mt-4 bg-white text-wine font-semibold text-sm px-4 py-2 rounded-lg">
            Ouvrir <ArrowRight size={16} />
          </span>
        </Link>
      ) : (
        <div className="card mb-6 text-center py-8">
          <p className="text-2xl">🎉</p>
          <p className="font-semibold mt-1">Tout est à jour</p>
          <p className="text-sm text-[var(--ink-soft)] mt-1">Rien n&apos;attend de décision. Profitez-en pour trouver de nouveaux domaines dans le Pipeline.</p>
          <Link href="/pipeline" className="btn-primary mt-4">Aller au Pipeline</Link>
        </div>
      )}

      {/* Le parcours d'un domaine, en 5 étapes */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        {etapes.map((e) => (
          <Link key={e.n} href={e.href} className="card card-link !p-4 relative">
            <span className="h-6 w-6 rounded-full bg-[var(--wine-soft)] text-wine text-xs font-bold grid place-items-center">{e.n}</span>
            <p className="font-semibold mt-2">{e.titre}</p>
            <p className="text-xs text-[var(--ink-mute)] mt-0.5">{e.texte}</p>
            {!!e.badge && <span className="badge badge-warning absolute top-3 right-3">{e.badge}</span>}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {stats.map((c) => (
          <Link key={c.label} href={c.href} className="card card-link !p-4">
            <p className="stat">{c.value}</p>
            <p className="stat-label mt-1">{c.label}</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="section-title mb-3">À décider ensuite ({reste.length})</h2>
          {reste.length === 0 ? (
            <p className="empty">Rien d&apos;autre en attente.</p>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {reste.map((e, i) => (
                <Link key={i} href={e.lien} className="flex justify-between items-center gap-3 py-3 hover:bg-[#faf8f6] -mx-2 px-2 rounded-lg">
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">
                      <span className={`badge mr-2 ${e.urgence === 'haute' ? 'badge-danger' : 'badge-warning'}`}>{typeLabels[e.type]}</span>
                      {e.titre}
                    </p>
                    <p className="text-xs text-[var(--ink-mute)] mt-1">{e.detail}</p>
                  </div>
                  <ArrowRight size={16} className="text-wine shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="flex justify-between items-center mb-3">
            <h2 className="section-title">Ma liste ({taches.length})</h2>
            <Link href="/taches" className="btn-ghost !py-1">Tout voir</Link>
          </div>
          {taches.length === 0 ? (
            <p className="empty">Aucune tâche en attente.</p>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {taches.slice(0, 8).map((t) => (
                <div key={t.id} className="flex justify-between items-center gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-sm">
                      {t.titre}
                      {clientName(t.client_id) && <span className="text-[var(--ink-mute)] font-normal"> · {clientName(t.client_id)}</span>}
                    </p>
                    {t.description && <p className="text-xs text-[var(--ink-mute)] mt-0.5 line-clamp-2">{t.description}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`badge ${prioriteBadge[t.priorite] || 'badge-info'}`}>{t.priorite}</span>
                    <button onClick={() => updateStatut(t.id, 'terminee')} className="btn-secondary !py-1 !px-3">Terminer</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {clientsSansPlan.length > 0 && (
        <div className="card mt-6">
          <div className="flex justify-between items-center mb-3">
            <h2 className="section-title">Clients sans plan de contenu ({clientsSansPlan.length})</h2>
            <Link href="/clients" className="btn-ghost !py-1">Voir les clients</Link>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {clientsSansPlan.map((c) => (
              <div key={c.id} className="flex justify-between items-center py-2.5">
                <div>
                  <p className="font-medium text-sm">{c.nom_domaine}</p>
                  <p className="text-xs text-[var(--ink-mute)]">{c.appellation} · {c.abonnement}</p>
                </div>
                <span className="badge badge-neutral">Plan en préparation</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
