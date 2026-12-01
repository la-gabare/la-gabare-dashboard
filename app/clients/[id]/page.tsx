'use client'

import { useEffect, useState } from 'react'
import { BADGE_STATUT_CLIENT, libelleStatut } from '@/lib/statuts-client'
import { useParams } from 'next/navigation'
import { fetchAdminData } from '@/lib/admin-data'
import { Client, Article, Post, PlanGeneration, MailHebdoRequest } from '@/lib/types'
import PaymentLinkGenerator from '@/components/PaymentLinkGenerator'
import EcheancierPanel from '@/components/EcheancierPanel'
import DevisPanel from '@/components/DevisPanel'
import HistoriqueMails from '@/components/HistoriqueMails'
import ProjetPanel from '@/components/ProjetPanel'
import ClientEditModal from '@/components/ClientEditModal'
import { avancementClient, CONSEIL_ETAPE, CONSEIL_TOUT_FAIT, type DonneesAvancement } from '@/lib/avancement-client'
import { ChevronDown, ChevronRight, Folder, ArrowLeft } from 'lucide-react'
import Link from 'next/link'

const abonnementQuotas: Record<string, string> = {
  village: '4 articles + 4 posts + 4 idées story / mois',
  reserve: '8 articles + 8 posts (6 idées photo, 2 carrousels) + 12 idées story / mois',
  grand_cru: '8 articles + 12 posts (8 idées photo, 2 carrousels, 2 scripts vidéo) + 20 idées story / mois',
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

export default function ClientDetailPage() {
  const params = useParams()
  // Arrivée depuis un lead (« Client + devis ») : le devis s'ouvre prérempli
  const [ouvrirDevis, setOuvrirDevis] = useState(false)
  const [onglet, setOnglet] = useState<'resume' | 'devis' | 'site' | 'contenu'>('resume')
  useEffect(() => {
    const devis = new URLSearchParams(window.location.search).get('devis') === '1'
    setOuvrirDevis(devis)
    if (devis) setOnglet('devis')
  }, [])
  const id = params.id as string

  const [client, setClient] = useState<Client | null>(null)
  const [articles, setArticles] = useState<Article[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [versionPaiement, setVersionPaiement] = useState(0)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({})
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>({})
  const [lastPlan, setLastPlan] = useState<PlanGeneration | null>(null)
  const [lastMail, setLastMail] = useState<MailHebdoRequest | null>(null)
  const [checkingSite, setCheckingSite] = useState(false)
  const [savingBoutique, setSavingBoutique] = useState(false)
  const [suivi, setSuivi] = useState<Pick<DonneesAvancement, 'devis' | 'echeances'> | null>(null)

  // Devis et versements, pour la barre d'avancement (rechargés après chaque changement de paiement)
  useEffect(() => {
    const lire = (url: string): Promise<Partial<DonneesAvancement>> => fetch(url).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
    Promise.all([lire(`/api/devis?client_id=${id}`), lire(`/api/echeancier?client_id=${id}`)])
      .then(([d, e]) => setSuivi({ devis: d.devis || [], echeances: e.echeances || [] }))
  }, [id, versionPaiement])

  useEffect(() => {
    const fetchData = async () => {
      const [clientRes, articlesRes, postsRes, plansRes, mailsRes] = await Promise.all([
        fetchAdminData<Client>('clients', { id }),
        fetchAdminData<Article>('articles', { eq_column: 'client_id', eq_value: id, order_column: 'date_publication_prevue' }),
        fetchAdminData<Post>('posts', { eq_column: 'client_id', eq_value: id, order_column: 'date_publication_prevue' }),
        fetchAdminData<PlanGeneration>('plans_generation', { eq_column: 'client_id', eq_value: id, order_column: 'created_at', order_asc: 'false' }),
        fetchAdminData<MailHebdoRequest>('mail_hebdo_requests', { eq_column: 'client_id', eq_value: id, order_column: 'created_at', order_asc: 'false' }),
      ])

      setClient(clientRes[0] || null)
      setArticles(articlesRes)
      setPosts(postsRes)
      setLastPlan(plansRes[0] || null)
      setLastMail(mailsRes[0] || null)
      setLoading(false)
    }
    fetchData()
  }, [id])


  const handleSendWeeklyEmail = async (dateDebut: string, dateFin: string) => {
    try {
      const res = await fetch('/api/mail-hebdo-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: client!.id, date_debut: dateDebut, date_fin: dateFin }),
      })
      if (res.ok) {
        const created = await res.json()
        setLastMail(created)
        alert('Mail hebdomadaire mis en file d\'attente : il part tout de suite.')
      } else {
        const err = await res.json()
        alert('Erreur: ' + err.error)
      }
    } catch (err) {
      alert('Erreur: ' + (err instanceof Error ? err.message : 'inconnue'))
    }
  }

  const checkSiteConnection = async () => {
    if (!client?.domaine) {
      alert('Aucun domaine configuré — remplis "URL du site" dans Éditer d\'abord.')
      return
    }
    setCheckingSite(true)
    try {
      const res = await fetch(`/api/public/articles?domain=${encodeURIComponent(client.domaine)}`)
      const data = await res.json()
      const count = data.publications?.length || 0
      alert(count > 0
        ? `✓ Connexion OK — ${count} article(s) publié(s) trouvé(s) pour ${client.domaine}.`
        : `⚠️ Connexion OK mais 0 article publié trouvé pour ${client.domaine} (normal si aucun article n'est encore publié).`)
    } catch (err) {
      alert('Erreur: ' + (err instanceof Error ? err.message : 'inconnue'))
    }
    setCheckingSite(false)
  }

  // Ouvre ou ferme la boutique (et l'espace pro) du client : clients.boutique_active
  const toggleBoutique = async (active: boolean) => {
    if (!client) return
    setSavingBoutique(true)
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ boutique_active: active }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Enregistrement impossible')
      setClient(data)
    } catch (err) {
      alert('Erreur: ' + (err instanceof Error ? err.message : 'inconnue'))
    }
    setSavingBoutique(false)
  }

  const toggleMonth = (m: string) => setExpandedMonths((prev) => ({ ...prev, [m]: !prev[m] }))
  const toggleWeek = (key: string) => setExpandedWeeks((prev) => ({ ...prev, [key]: !prev[key] }))

  if (loading) return <div className="container-dashboard">Chargement...</div>
  if (!client) return <div className="container-dashboard">Client introuvable</div>

  const planItems: PlanItem[] = [
    ...articles
      .filter((a) => a.date_publication_prevue)
      .map((a) => ({ id: `a${a.id}`, type: 'article' as const, label: a.titre, date: a.date_publication_prevue!, status: a.status })),
    ...posts
      .filter((p) => p.date_publication_prevue)
      .map((p) => ({ id: `p${p.id}`, type: 'post' as const, label: `${p.reseau} · ${p.format} — ${p.contenu.slice(0, 50)}`, date: p.date_publication_prevue!, status: p.status })),
  ]
  const avancement = suivi ? avancementClient({ client: client as DonneesAvancement['client'], ...suivi }) : null
  const months = Array.from(new Set(planItems.map((i) => i.date.slice(0, 7)))).sort().reverse()

  return (
    <div className="container-dashboard space-y-6">
      <Link href="/clients" className="inline-flex items-center gap-1 text-sm text-[var(--ink-soft)] hover:text-wine"><ArrowLeft size={14} /> Tous les clients</Link>
      <div className="page-head !mb-0">
        <div>
          <h1 className="page-title">{client.nom_domaine}</h1>
          <p className="page-sub flex flex-wrap items-center gap-2">
            {[client.appellation, client.region].filter(Boolean).join(' — ')}
            <span className={`badge ${BADGE_STATUT_CLIENT[client.statut || ''] || 'badge-neutral'}`}>{libelleStatut(client.statut)}</span>
          </p>
        </div>
        <button onClick={() => setEditModalOpen(true)} className="btn-secondary">Modifier la fiche</button>
      </div>

      {avancement && (
        <ol className="avancement" aria-label="Avancement du client">
          {avancement.map((e, i) => (
            <li key={e.cle} className={`avancement-etape is-${e.etat}`}>
              <span className="avancement-rond">{e.etat === 'fait' ? '✓' : i + 1}</span>
              <span className="avancement-titre">{e.titre}</span>
              {e.detail && e.etat !== 'a_venir' && <span className="avancement-detail">{e.detail}</span>}
            </li>
          ))}
        </ol>
      )}

      {/* Que faire maintenant ? Une phrase selon l'état du client */}
      <div className="help-box">
        <b>Prochaine étape :</b>{' '}
        {client.statut === 'inactif'
          ? 'ce client est inactif (résilié ou mois offerts terminés sans paiement). Voir s\'il faut le relancer.'
          : !avancement
            ? '…'
            : (() => { const e = avancement.find((x) => x.etat === 'en_cours'); return e ? CONSEIL_ETAPE[e.cle] : CONSEIL_TOUT_FAIT })()}
      </div>

      <div className="segmented" role="tablist">
        {([['resume', 'Résumé'], ['devis', 'Devis et paiements'], ['site', 'Site'], ['contenu', `Contenu (${articles.length + posts.length})`]] as const).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setOnglet(k)}
            role="tab"
            aria-selected={onglet === k}
            className={onglet === k ? 'is-actif' : ''}
          >
            {l}
          </button>
        ))}
      </div>

      <ClientEditModal
        client={client}
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        onSave={(updatedClient) => setClient(updatedClient)}
      />

      {!client.domaine && (
        <div className="card border-yellow-400 bg-yellow-50">
          <p className="text-sm text-yellow-800">
            ⚠️ Aucune URL de site renseignée pour ce client — ses articles publiés ne remonteront pas sur son site tant que le champ "URL du site" n'est pas rempli dans <button onClick={() => setEditModalOpen(true)} className="underline font-semibold">Éditer</button>.
          </p>
        </div>
      )}

      {onglet === 'resume' && (<>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Fiche client</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-gray-600">Email</dt><dd>{client.email_contact}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Type de vin</dt><dd>{client.type_vin || '-'}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Style</dt><dd>{client.style || '-'}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Public cible</dt><dd>{client.public_cible || '-'}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Tone de voix</dt><dd>{client.tone_voix || '-'}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Statut</dt><dd><span className={`badge ${BADGE_STATUT_CLIENT[client.statut || ''] || 'badge-neutral'}`}>{libelleStatut(client.statut)}</span></dd></div>
            <div className="flex justify-between items-center">
              <dt className="text-gray-600">Site</dt>
              <dd className="flex items-center gap-2">
                {client.site_url ? <a href={client.site_url} target="_blank" rel="noopener noreferrer" className="text-wine hover:underline">{client.site_url}</a> : '-'}
                <button
                  onClick={checkSiteConnection}
                  disabled={checkingSite}
                  className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded text-xs hover:bg-gray-300 disabled:opacity-50"
                >
                  {checkingSite ? '...' : 'Vérifier'}
                </button>
              </dd>
            </div>
            <div className="flex justify-between"><dt className="text-gray-600">Pack site</dt><dd>{client.pack_site ? <span className="badge badge-info">{client.pack_site}</span> : '-'}</dd></div>
            <div className="flex justify-between items-center">
              <dt className="text-gray-600">Boutique en ligne</dt>
              <dd>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(client.boutique_active)}
                    disabled={savingBoutique}
                    onChange={(e) => toggleBoutique(e.target.checked)}
                    className="h-4 w-4 accent-wine"
                  />
                  <span>{savingBoutique ? '...' : client.boutique_active ? 'Active' : 'Inactive'}</span>
                </label>
              </dd>
            </div>
            {client.boutique_active && (
              <p className="text-xs text-gray-500 text-right">
                {client.stripe_account_id
                  ? 'Stripe connecté : la boutique encaisse les commandes.'
                  : 'Stripe pas encore connecté par le client (Espace client › Ma boutique) : les paiements sont bloqués.'}
              </p>
            )}
          </dl>
        </div>

        <div className="card">
          <h2 className="text-xl font-bold mb-4">Abonnement</h2>
          <p className="badge badge-info mb-3">{client.abonnement}</p>
          <p className="text-sm text-gray-600">{abonnementQuotas[client.abonnement] || 'Quota non défini'}</p>
          <label className="flex items-center gap-2 text-sm mt-3">
            <input type="checkbox" checked={!(client as Client & { offres_desactivees?: boolean }).offres_desactivees}
              onChange={async (e) => {
                const res = await fetch(`/api/clients/${client.id}`, {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ offres_desactivees: !e.target.checked }),
                })
                if (res.ok) setClient(await res.json())
              }} />
            Propositions d&apos;options automatiques (boutique, traduction, formule supérieure)
          </label>
          {client.histoire && (
            <>
              <h3 className="font-semibold mt-4 mb-1 text-sm">Histoire</h3>
              <p className="text-sm text-gray-600">{client.histoire}</p>
            </>
          )}
        </div>
      </div>

      {client.profil_client_complet && Object.keys(client.profil_client_complet).length > 0 && (
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Formulaire complet</h2>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
            {Object.entries(client.profil_client_complet).map(([key, value]) => {
              const label = key
                .replace(/_/g, ' ')
                .replace(/\b\w/g, (c) => c.toUpperCase())
              const displayValue = Array.isArray(value)
                ? value.join(', ')
                : typeof value === 'object' && value !== null
                  ? JSON.stringify(value)
                  : String(value ?? '-')
              return (
                <div key={key} className="flex justify-between gap-4 border-b pb-1">
                  <dt className="text-gray-600 shrink-0">{label}</dt>
                  <dd className="text-right">{displayValue || '-'}</dd>
                </div>
              )
            })}
          </dl>
        </div>
      )}

      </>)}

      {onglet === 'devis' && (<>
      <DevisPanel client={client} ouvrir={ouvrirDevis} onChange={() => setVersionPaiement((v) => v + 1)} />

      <EcheancierPanel key={versionPaiement} client={client} />
      <HistoriqueMails client={client} />

      <PaymentLinkGenerator client={client} />
      </>)}

      {onglet === 'site' && (<>
      <ProjetPanel key={`projet-${versionPaiement}`} client={client} onChange={async () => {
        const [c] = await fetchAdminData<Client>('clients', { id })
        if (c) setClient(c)
        setVersionPaiement((v) => v + 1)
      }} />

      </>)}

      {onglet === 'contenu' && (<>
      <div className="card">
        <h2 className="text-xl font-bold mb-1">Plan éditorial</h2>
        <p className="text-sm text-gray-500">
          Automatique : généré dès que l&apos;abonnement est actif (ou que la formule change), puis automatiquement tous les 30 jours.
        </p>
        <div className="mt-3 text-sm text-gray-600 space-y-1">
          <p>
            Dernier plan généré :{' '}
            {lastPlan
              ? `${new Date(lastPlan.created_at).toLocaleString('fr-FR')} (${lastPlan.status})`
              : 'jamais'}
          </p>
          <p>
            Dernier mail hebdomadaire envoyé :{' '}
            {lastMail
              ? `${new Date(lastMail.created_at).toLocaleString('fr-FR')} (${lastMail.status})`
              : 'jamais'}
          </p>
        </div>
      </div>

      {months.length > 0 && (
        <div className="card">
          <h2 className="text-xl font-bold mb-4">Plan du mois</h2>
          <div className="space-y-2">
            {months.map((m) => {
              const monthItems = planItems.filter((i) => i.date.slice(0, 7) === m)
              return (
                <div key={m} className="border rounded-lg">
                  <button
                    onClick={() => toggleMonth(m)}
                    className="w-full flex items-center gap-2 px-4 py-3 font-semibold text-left"
                  >
                    {expandedMonths[m] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    Plan de {monthLabel(m)} ({monthItems.length} éléments)
                  </button>
                  {expandedMonths[m] && (
                    <div className="px-4 pb-4 space-y-2">
                      {[1, 2, 3, 4].map((w) => {
                        const weekItems = monthItems
                          .filter((i) => weekOfMonth(i.date) === w)
                          .sort((a, b) => a.date.localeCompare(b.date))
                        const weekKey = `${m}-s${w}`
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
                                <div className="pt-2 flex justify-end">
                                  <button
                                    onClick={() => {
                                      const { start, end } = weekRange(m, w)
                                      handleSendWeeklyEmail(start, end)
                                    }}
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
        </div>
      )}

      <div className="card">
        <h2 className="text-xl font-bold mb-4">Articles ({articles.length})</h2>
        {articles.length === 0 ? (
          <p className="text-gray-500 text-sm">Aucun article</p>
        ) : (
          <div className="space-y-2">
            {articles.map((a) => (
              <div key={a.id} className="flex justify-between items-center border-b pb-2">
                <div>
                  <p className="font-medium">{a.titre}</p>
                  <p className="text-xs text-gray-500">{a.date_publication_prevue || 'Pas de date'}</p>
                </div>
                <span className="badge badge-info">{a.status || 'brouillon'}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="text-xl font-bold mb-4">Posts ({posts.length})</h2>
        {posts.length === 0 ? (
          <p className="text-gray-500 text-sm">Aucun post</p>
        ) : (
          <div className="space-y-2">
            {posts.map((p) => (
              <div key={p.id} className="flex justify-between items-center border-b pb-2">
                <div>
                  <p className="font-medium">{p.contenu.slice(0, 60)}...</p>
                  <p className="text-xs text-gray-500">{p.reseau} · {p.format} · {p.date_publication_prevue || 'Pas de date'}</p>
                </div>
                <span className="badge badge-info">{p.status || 'brouillon'}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      </>)}
    </div>
  )
}
