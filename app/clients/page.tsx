'use client'

import { Fragment, useEffect, useState } from 'react'
import { BADGE_STATUT_CLIENT, libelleStatut } from '@/lib/statuts-client'
import Link from 'next/link'
import { fetchAdminData } from '@/lib/admin-data'
import { Client, Article, Post, PlanGeneration, MailHebdoRequest } from '@/lib/types'
import { ChevronDown, ChevronRight, Folder, UserPlus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import CreateClientModal from '@/components/CreateClientModal'

const abonnementLabels: Record<string, string> = {
  village: 'Village',
  reserve: 'Réserve',
  grand_cru: 'Grand Cru',
}

type PlanItem = {
  id: string
  type: 'article' | 'post'
  label: string
  date: string
  status?: string
}

const weekOfMonth = (dateStr: string) => {
  const day = parseInt(dateStr.split('-')[2], 10)
  return Math.min(4, Math.ceil(day / 7))
}

const monthLabel = (mois: string) => {
  const label = new Date(mois + '-01T00:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

const weekRange = (mois: string, w: number) => {
  const [y, m] = mois.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const start = (w - 1) * 7 + 1
  const end = Math.min(w < 4 ? w * 7 : daysInMonth, daysInMonth)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { start: `${mois}-${pad(start)}`, end: `${mois}-${pad(end)}` }
}

export default function ClientsPage() {
  const router = useRouter()
  const [recherche, setRecherche] = useState('')
  const [nouveauClient, setNouveauClient] = useState(false)
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedClient, setExpandedClient] = useState<number | null>(null)
  const [planLoading, setPlanLoading] = useState<number | null>(null)
  const [planCache, setPlanCache] = useState<Record<number, PlanItem[]>>({})
  const [lastPlanCache, setLastPlanCache] = useState<Record<number, PlanGeneration | null>>({})
  const [mailRequestsCache, setMailRequestsCache] = useState<Record<number, MailHebdoRequest[]>>({})
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({})
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const fetchClients = async () => {
      const data = await fetchAdminData<Client>('clients', { order_column: 'created_at', order_asc: 'false' })
      setClients(data)
      setLoading(false)
    }
    fetchClients()
  }, [])

  const handleSendWeeklyEmail = async (client: Client, dateDebut: string, dateFin: string) => {
    try {
      const res = await fetch('/api/mail-hebdo-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: client.id, date_debut: dateDebut, date_fin: dateFin }),
      })
      if (res.ok) {
        const created = await res.json()
        setMailRequestsCache((prev) => ({ ...prev, [client.id]: [created, ...(prev[client.id] || [])] }))
        alert('Mail hebdomadaire mis en file d\'attente pour ' + client.nom_domaine + '.')
      } else {
        const err = await res.json()
        alert('Erreur: ' + err.error)
      }
    } catch (err) {
      alert('Erreur: ' + (err instanceof Error ? err.message : 'inconnue'))
    }
  }

  const toggleClientPlan = async (client: Client) => {
    if (expandedClient === client.id) {
      setExpandedClient(null)
      return
    }
    setExpandedClient(client.id)
    if (!planCache[client.id]) {
      setPlanLoading(client.id)
      const [articlesRes, postsRes, plansRes, mailsRes] = await Promise.all([
        fetchAdminData<Article>('articles', { eq_column: 'client_id', eq_value: String(client.id), order_column: 'date_publication_prevue' }),
        fetchAdminData<Post>('posts', { eq_column: 'client_id', eq_value: String(client.id), order_column: 'date_publication_prevue' }),
        fetchAdminData<PlanGeneration>('plans_generation', { eq_column: 'client_id', eq_value: String(client.id), order_column: 'created_at', order_asc: 'false' }),
        fetchAdminData<MailHebdoRequest>('mail_hebdo_requests', { eq_column: 'client_id', eq_value: String(client.id), order_column: 'created_at', order_asc: 'false' }),
      ])
      const items: PlanItem[] = [
        ...articlesRes
          .filter((a) => a.date_publication_prevue)
          .map((a) => ({ id: `a${a.id}`, type: 'article' as const, label: a.titre, date: a.date_publication_prevue!, status: a.status })),
        ...postsRes
          .filter((p) => p.date_publication_prevue)
          .map((p) => ({ id: `p${p.id}`, type: 'post' as const, label: `${p.reseau} · ${p.format} — ${p.contenu.slice(0, 50)}`, date: p.date_publication_prevue!, status: p.status })),
      ]
      setPlanCache((prev) => ({ ...prev, [client.id]: items }))
      setLastPlanCache((prev) => ({ ...prev, [client.id]: plansRes[0] || null }))
      setMailRequestsCache((prev) => ({ ...prev, [client.id]: mailsRes }))
      setPlanLoading(null)
    }
  }

  const toggleMonth = (key: string) => setExpandedMonths((prev) => ({ ...prev, [key]: !prev[key] }))
  const toggleWeek = (key: string) => setExpandedWeeks((prev) => ({ ...prev, [key]: !prev[key] }))

  return (
    <div className="container-dashboard">
      <div className="page-head">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-sub">Les vignerons qui ont signé. Cliquez sur un nom pour voir son devis, ses paiements, son site et son contenu.</p>
        </div>
        <button onClick={() => setNouveauClient(true)} className="btn-primary flex items-center gap-2">
          <UserPlus size={16} /> Nouveau client
        </button>
      </div>
      {nouveauClient && (
        <CreateClientModal
          onClose={() => setNouveauClient(false)}
          onCreated={(c) => router.push(`/clients/${c.id}`)}
        />
      )}

      <input
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        placeholder="Chercher un domaine, une appellation, un e-mail…"
        className="w-full max-w-md border px-3 py-2 text-sm mb-4"
      />

      {/* Devis demandés par des vignerons qui ne sont pas encore clients : ils le deviennent en acceptant le devis */}
      {clients.some((c) => c.statut === 'devis') && (
        <div className="card mb-4">
          <h2 className="section-title">Devis en cours <span className="text-sm font-normal text-[var(--ink-mute)]">· pas encore clients</span></h2>
          <div className="divide-y divide-[var(--line)] mt-2">
            {clients.filter((c) => c.statut === 'devis').map((c) => (
              <div key={c.id} className="flex justify-between items-center gap-3 py-2.5">
                <div>
                  <p className="font-semibold text-sm">{c.nom_domaine}</p>
                  <p className="text-xs text-[var(--ink-mute)]">{[c.appellation, c.email_contact].filter(Boolean).join(' · ')}</p>
                </div>
                <Link href={`/clients/${c.id}?devis=1`} className="btn-secondary !py-1">Voir le devis</Link>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        {loading ? (
          <p className="empty">Chargement…</p>
        ) : clients.length === 0 ? (
          <p className="empty">Aucun client pour l&apos;instant. Un client se crée depuis une demande (menu Demandes) ou avec « Nouveau client ».</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Domaine</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Appellation</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Abonnement</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Statut</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Email</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {clients.filter((c) => c.statut !== 'devis').filter((c) => !recherche.trim() || [c.nom_domaine, c.appellation, c.email_contact].some((v) => v?.toLowerCase().includes(recherche.trim().toLowerCase()))).map((client) => {
                  const items = planCache[client.id] || []
                  const months = Array.from(new Set(items.map((i) => i.date.slice(0, 7)))).sort().reverse()
                  const lastPlan = lastPlanCache[client.id]
                  const mailRequests = mailRequestsCache[client.id] || []
                  return (
                    <Fragment key={client.id}>
                      <tr className="border-b hover:bg-gray-50">
                        <td className="px-4 py-3 font-semibold"><Link href={`/clients/${client.id}`} className="hover:text-wine hover:underline">{client.nom_domaine}</Link></td>
                        <td className="px-4 py-3 text-sm">{client.appellation || '-'}</td>
                        <td className="px-4 py-3">
                          <span className="badge badge-info">
                            {abonnementLabels[client.abonnement] || client.abonnement}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`badge ${BADGE_STATUT_CLIENT[client.statut || ''] || 'badge-neutral'}`}>{libelleStatut(client.statut)}</span>
                        </td>
                        <td className="px-4 py-3 text-sm">{client.email_contact}</td>
                        <td className="px-4 py-3 space-x-2 flex">
                          <Link href={`/clients/${client.id}`} className="btn-secondary !py-1">
                            Ouvrir la fiche
                          </Link>
                          <button
                            onClick={() => toggleClientPlan(client)}
                            title="Plan du mois"
                            className="px-2 py-1 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300"
                          >
                            {expandedClient === client.id ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </button>
                        </td>
                      </tr>
                      {expandedClient === client.id && (
                        <tr className="border-b bg-gray-50">
                          <td colSpan={6} className="px-4 py-4">
                            {planLoading === client.id ? (
                              <p className="text-sm text-gray-500">Chargement du plan...</p>
                            ) : months.length === 0 ? (
                              <p className="text-sm text-gray-500">Aucun plan pour ce client</p>
                            ) : (
                              <div className="space-y-2">
                                {months.map((m) => {
                                  const monthKey = `${client.id}-${m}`
                                  const monthItems = items.filter((i) => i.date.slice(0, 7) === m)
                                  return (
                                    <div key={m} className="border rounded-lg bg-white">
                                      <button
                                        onClick={() => toggleMonth(monthKey)}
                                        className="w-full flex items-center justify-between gap-2 px-4 py-3 font-semibold text-left text-sm"
                                      >
                                        <span className="flex items-center gap-2">
                                          {expandedMonths[monthKey] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                                          Plan de {monthLabel(m)} ({monthItems.length} éléments)
                                        </span>
                                        <span className="text-xs font-normal text-gray-500">
                                          {lastPlan
                                            ? `Généré le ${new Date(lastPlan.created_at).toLocaleDateString('fr-FR')} (${lastPlan.status})`
                                            : 'Jamais généré'}
                                        </span>
                                      </button>
                                      {expandedMonths[monthKey] && (
                                        <div className="px-4 pb-4 space-y-2">
                                          {[1, 2, 3, 4].map((w) => {
                                            const weekItems = monthItems
                                              .filter((i) => weekOfMonth(i.date) === w)
                                              .sort((a, b) => a.date.localeCompare(b.date))
                                            const weekKey = `${monthKey}-s${w}`
                                            const { start, end } = weekRange(m, w)
                                            const lastMailForWeek = mailRequests.find((r) => r.date_debut === start && r.date_fin === end)
                                            return (
                                              <div key={w} className="border rounded-lg bg-gray-50">
                                                <button
                                                  onClick={() => toggleWeek(weekKey)}
                                                  className="w-full flex items-center gap-2 px-3 py-2 text-sm font-semibold text-left"
                                                >
                                                  {expandedWeeks[weekKey] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                                  <Folder size={14} />
                                                  Semaine {w} ({weekItems.length})
                                                </button>
                                                {expandedWeeks[weekKey] && (
                                                  <div className="px-3 pb-3 space-y-1">
                                                    {weekItems.length === 0 ? (
                                                      <p className="text-xs text-gray-500">Rien cette semaine</p>
                                                    ) : (
                                                      weekItems.map((it) => (
                                                        <div key={it.id} className="flex justify-between items-center text-sm border-b py-1">
                                                          <span>
                                                            <span className={`badge ${it.type === 'article' ? 'badge-info' : 'badge-warning'} mr-2`}>
                                                              {it.type === 'article' ? 'Article' : 'Post'}
                                                            </span>
                                                            {it.label}
                                                          </span>
                                                          <span className="text-xs text-gray-500 whitespace-nowrap ml-3">{it.date} · {it.status || 'brouillon'}</span>
                                                        </div>
                                                      ))
                                                    )}
                                                    <div className="pt-2 flex justify-between items-center">
                                                      <span className="text-xs text-gray-500">
                                                        {lastMailForWeek
                                                          ? `Envoyé le ${new Date(lastMailForWeek.created_at).toLocaleDateString('fr-FR')} (${lastMailForWeek.status})`
                                                          : 'Jamais envoyé'}
                                                      </span>
                                                      <button
                                                        onClick={() => handleSendWeeklyEmail(client, start, end)}
                                                        className="px-3 py-1 bg-wine text-white rounded text-xs hover:opacity-90"
                                                      >
                                                        📧 Envoyer le mail hebdomadaire (Semaine {w})
                                                      </button>
                                                    </div>
                                                  </div>
                                                )}
                                              </div>
                                            )
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
