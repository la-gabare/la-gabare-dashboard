'use client'

import { Fragment, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { fetchAdminData } from '@/lib/admin-data'
import { Lead, CahierDesCharges } from '@/lib/types'
import { ChevronDown, ChevronUp, Send, UserPlus, Trash2, FileText } from 'lucide-react'
import CreateClientModal from '@/components/CreateClientModal'

type DisplayLead = Lead & { _source: 'leads' | 'cahier_des_charges' }
type Brief = Record<string, unknown> & { id: number; lead_id?: number | null; email?: string | null; created_at: string }

// Libellés du brief détaillé (formulaire-complet.html), dans l'ordre d'affichage
const briefLabels: [string, string][] = [
  ['nom_domaine', 'Domaine'], ['appellation', 'Appellation'], ['slogan', 'Slogan'], ['presentation', 'Présentation'],
  ['liste_cuvees', 'Cuvées'], ['site_existant', 'Site existant'], ['site_url', 'URL du site'],
  ['instagram_handle', 'Instagram'], ['facebook_page', 'Facebook'], ['tiktok_handle', 'TikTok'],
  ['manager', 'Gestion actuelle'], ['budget_actuel', 'Budget actuel'], ['concurrents', 'Concurrents'],
  ['positionnement', 'Positionnement'], ['kpi_12mois', 'Objectif 12 mois'], ['kpis', 'Indicateurs'],
  ['budget_solution', 'Budget'], ['urgence', 'Urgence'], ['type_site', 'Type de site'], ['style_visuel', 'Style'],
  ['couleurs', 'Couleurs'], ['lien_inspirations', 'Inspirations'], ['photos_disponibles', 'Photos'],
  ['frequence_publication', 'Fréquence de publication'], ['reseaux_prioritaires', 'Réseaux prioritaires'],
  ['messages_cles', 'Messages clés'], ['blog_souhaite', 'Blog'], ['loi_evin', 'Loi Évin'],
  ['certifications', 'Certifications'], ['restrictions', 'Restrictions'], ['remarques', 'Remarques'],
  ['nom_contact', 'Contact'], ['fonction', 'Fonction'], ['telephone', 'Téléphone'], ['email', 'E-mail'],
  ['decision_maker', 'Décisionnaire'], ['disponibilite', 'Disponibilité'],
]
const briefCases: [string, string][] = [
  ['reseau_instagram', 'Instagram'], ['reseau_facebook', 'Facebook'], ['reseau_linkedin', 'LinkedIn'], ['reseau_tiktok', 'TikTok'],
  ['cible_particuliers', 'Cible : particuliers'], ['cible_cavistes', 'Cible : cavistes'], ['cible_restaurants', 'Cible : restaurants'],
  ['cible_export', 'Cible : export'], ['cible_professionnels', 'Cible : professionnels'],
  ['obj_vente', 'Objectif : ventes directes'], ['obj_visibilite', 'Objectif : visibilité'], ['obj_fidelite', 'Objectif : fidélisation'],
  ['obj_recrutement', 'Objectif : revendeurs'], ['obj_engagement', 'Objectif : communauté'], ['obj_conformite', 'Objectif : loi Évin'],
  ['contenu_textes', 'Contenus : textes'], ['contenu_photos', 'Contenus : photos'], ['contenu_videos', 'Contenus : vidéos'],
  ['contenu_documents', 'Contenus : documents'], ['contenu_rien', 'Contenus : à créer'],
]

function cahierToLead(c: CahierDesCharges): DisplayLead {
  return {
    id: c.id,
    created_at: c.created_at,
    domaine: c.nom_domaine || '',
    appellation: c.appellation,
    nom: c.nom_contact || '',
    email: c.email || '',
    tel: c.telephone,
    message: c.remarques_prompt,
    consent: c.consent_cgv,
    pack_demande: c.pack_choisi,
    style_visuel: c.style_visuel,
    couleurs_souhaitees: c.couleurs_souhaitees,
    liste_cuvees: c.liste_cuvees,
    slogan: c.slogan,
    type_demande: 'site',
    statut: c.traite ? 'mail_envoye' : 'reception',
    _source: 'cahier_des_charges',
  }
}

const typeLabels: Record<string, string> = {
  site: 'Demande de site',
  abonnement: 'Abonnement seul',
}

const statutLabels: Record<string, string> = {
  reception: 'Réception',
  mail_envoye: 'Mail envoyé',
  relance: 'Relancé',
  rdv_pris: 'RDV pris',
  formulaire_complete: 'Formulaire complété',
  client: 'Devenu client',
  archive: 'Archivé',
}

const statutColors: Record<string, string> = {
  reception: 'badge-warning',
  mail_envoye: 'badge-info',
  relance: 'badge-warning',
  rdv_pris: 'badge-success',
  formulaire_complete: 'badge-success',
  client: 'badge-success',
  archive: 'badge-danger',
}

export default function LeadsPage() {
  const router = useRouter()
  const [leads, setLeads] = useState<DisplayLead[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [filter, setFilter] = useState<'tous' | 'site' | 'abonnement'>('tous')
  const [sending, setSending] = useState<number | null>(null)
  const [clientLead, setClientLead] = useState<DisplayLead | null>(null)
  const [briefs, setBriefs] = useState<Brief[]>([])
  const [briefOuvert, setBriefOuvert] = useState<Brief | null>(null)

  const fetchLeads = async () => {
    const [leadsData, cahiersData, briefsData] = await Promise.all([
      fetchAdminData<Lead>('leads', { order_column: 'created_at', order_asc: 'false' }),
      fetchAdminData<CahierDesCharges>('cahier_des_charges', { order_column: 'created_at', order_asc: 'false' }),
      fetchAdminData<Brief>('formulaire_complet', { order_column: 'created_at', order_asc: 'false' }),
    ])
    setBriefs(briefsData)
    const merged: DisplayLead[] = [
      ...leadsData.map((l) => ({ ...l, _source: 'leads' as const })),
      ...cahiersData.map(cahierToLead),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    setLeads(merged)
    setLoading(false)
  }

  useEffect(() => {
    fetchLeads()
  }, [])

  // Brief détaillé d'un lead : rattaché par lead_id, sinon par adresse e-mail
  const briefDe = (lead: DisplayLead) => {
    if (lead._source !== 'leads') return null
    const email = (lead.email || '').toLowerCase()
    return briefs.find((b) => b.lead_id === lead.id)
      || briefs.find((b) => !b.lead_id && email && (b.email || '').toLowerCase() === email)
      || null
  }

  const triggerMail = async (lead: DisplayLead) => {
    if (!confirm(`Envoyer le mail de prise de contact à ${lead.email} ?`)) return
    setSending(lead.id)
    try {
      const res = await fetch('/api/leads/envoyer-mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: lead.id, source: lead._source }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert("Le mail n'est pas parti : " + (data.error || res.status))
        return
      }
      alert(`Mail envoyé à ${data.email}.`)
      fetchLeads()
    } finally {
      setSending(null)
    }
  }

  const handleDelete = async (lead: DisplayLead) => {
    if (!confirm(`Supprimer définitivement "${lead.nom}" (${lead.domaine}) ?`)) return

    const endpoint = lead._source === 'cahier_des_charges' ? '/api/cahier-des-charges' : '/api/leads'
    const res = await fetch(`${endpoint}?id=${lead.id}`, { method: 'DELETE' })

    if (!res.ok) {
      const err = await res.json()
      alert('Erreur: ' + err.error)
      return
    }
    fetchLeads()
  }

  const filteredLeads = filter === 'tous' ? leads : leads.filter((l) => (l.type_demande || 'site') === filter)

  return (
    <div className="container-dashboard">
      <div className="page-head">
        <div>
          <h1 className="page-title">Demandes</h1>
          <p className="page-sub">Les vignerons qui ont écrit, rempli un formulaire ou pris rendez-vous. Répondez-leur, puis créez le client et son devis.</p>
        </div>
      </div>

      <div className="flex space-x-2 mb-6">
        {(['tous', 'site', 'abonnement'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${
              filter === f ? 'bg-wine text-white' : 'bg-gray-200 text-gray-700'
            }`}
          >
            {f === 'tous' ? 'Tous' : typeLabels[f]}
          </button>
        ))}
      </div>

      <div className="card">
        {loading ? (
          <p className="text-gray-500">Chargement...</p>
        ) : filteredLeads.length === 0 ? (
          <p className="text-gray-500">Aucun lead</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-100 border-b">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Type</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Nom</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Domaine</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Pack / Gamme</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Email</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Statut</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold">Date</th>
                  <th className="px-4 py-3 text-left text-sm font-semibold"></th>
                  <th className="px-4 py-3 text-left text-sm font-semibold"></th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead) => (
                  <Fragment key={lead.id}>
                    <tr className="border-b hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <span className={`badge ${lead.type_demande === 'abonnement' ? 'badge-success' : 'badge-info'}`}>
                          {typeLabels[lead.type_demande || 'site']}
                        </span>
                        {lead._source === 'cahier_des_charges' && (
                          <span className="block text-xs text-gray-400 mt-1">cahier des charges</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium">{lead.nom}</td>
                      <td className="px-4 py-3 text-sm">{lead.domaine}</td>
                      <td className="px-4 py-3 text-sm">{lead.pack_demande || '-'}</td>
                      <td className="px-4 py-3 text-sm">{lead.email}</td>
                      <td className="px-4 py-3">
                        <span className={`badge ${statutColors[lead.statut || 'reception']}`}>
                          {statutLabels[lead.statut || 'reception']}
                        </span>
                        {lead.statut === 'rdv_pris' && lead.rdv_at && (
                          <span className="block text-xs text-gray-500 mt-1">
                            {new Date(lead.rdv_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {new Date(lead.created_at).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex space-x-2">
                          <button
                            onClick={() => triggerMail(lead)}
                            disabled={sending === lead.id}
                            title="Envoyer / renvoyer le mail de prise de contact"
                            className="flex items-center space-x-1 text-xs px-2 py-1 rounded bg-wine text-white hover:bg-wine/90 disabled:opacity-50"
                          >
                            <Send size={14} />
                            <span>{sending === lead.id ? '...' : 'Mail'}</span>
                          </button>
                          {briefDe(lead) && (
                            <button
                              onClick={() => setBriefOuvert(briefDe(lead))}
                              title="Voir le brief détaillé rempli par le prospect"
                              className="flex items-center space-x-1 text-xs px-2 py-1 rounded bg-green-700 text-white hover:opacity-90"
                            >
                              <FileText size={14} />
                              <span>Brief</span>
                            </button>
                          )}
                          <button
                            onClick={() => setClientLead(lead)}
                            title="Créer le client et préparer son devis (après le RDV)"
                            className="flex items-center space-x-1 text-xs px-2 py-1 rounded text-white hover:opacity-90"
                            style={{ backgroundColor: '#B08D57' }}
                          >
                            <UserPlus size={14} />
                            <span>Client + devis</span>
                          </button>
                          <button
                            onClick={() => handleDelete(lead)}
                            title="Supprimer"
                            className="flex items-center space-x-1 text-xs px-2 py-1 rounded bg-gray-200 text-gray-700 hover:bg-red-100 hover:text-red-700"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setExpanded(expanded === lead.id ? null : lead.id)}
                          className="p-1 hover:bg-gray-200 rounded"
                        >
                          {expanded === lead.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                      </td>
                    </tr>
                    {expanded === lead.id && (
                      <tr className="bg-gray-50 border-b">
                        <td colSpan={9} className="px-4 py-4">
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2 text-sm">
                            <div><span className="text-gray-500">Appellation :</span> {lead.appellation || '-'}</div>
                            <div><span className="text-gray-500">Superficie :</span> {lead.surface || '-'}</div>
                            <div><span className="text-gray-500">Vente directe :</span> {lead.directe || '-'}</div>
                            <div><span className="text-gray-500">Slogan :</span> {lead.slogan || '-'}</div>
                            <div><span className="text-gray-500">Site existant :</span> {lead.site || '-'}</div>
                            <div><span className="text-gray-500">URL :</span> {lead.url || '-'}</div>
                            <div><span className="text-gray-500">Réseaux :</span> {lead.reseaux || '-'}</div>
                            <div><span className="text-gray-500">Budget :</span> {lead.budget || '-'}</div>
                            <div><span className="text-gray-500">Échéance :</span> {lead.echeance || '-'}</div>
                            <div><span className="text-gray-500">Téléphone :</span> {lead.tel || '-'}</div>
                            <div><span className="text-gray-500">Style visuel :</span> {lead.style_visuel || '-'}</div>
                            <div><span className="text-gray-500">Couleurs :</span> {lead.couleurs_souhaitees || '-'}</div>
                            <div><span className="text-gray-500">Cuvées :</span> {lead.liste_cuvees || '-'}</div>
                            <div className="col-span-2 md:col-span-3"><span className="text-gray-500">Besoins :</span> {lead.besoins || '-'}</div>
                            <div className="col-span-2 md:col-span-3"><span className="text-gray-500">Message :</span> {lead.message || '-'}</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {briefOuvert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setBriefOuvert(null)}>
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-2xl font-bold">Brief — {String(briefOuvert.nom_domaine || '')}</h2>
                <p className="text-sm text-gray-500">Reçu le {new Date(briefOuvert.created_at).toLocaleString('fr-FR')}</p>
              </div>
              <button onClick={() => setBriefOuvert(null)} className="text-gray-500 hover:text-gray-800 text-xl" aria-label="Fermer">✕</button>
            </div>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {briefLabels.filter(([k]) => briefOuvert[k]).map(([k, label]) => (
                <div key={k} className={String(briefOuvert[k]).length > 60 ? 'md:col-span-2' : ''}>
                  <dt className="text-gray-500">{label}</dt>
                  <dd className="whitespace-pre-line">{String(briefOuvert[k])}</dd>
                </div>
              ))}
            </dl>
            {briefCases.some(([k]) => briefOuvert[k]) && (
              <div className="flex flex-wrap gap-2 mt-4">
                {briefCases.filter(([k]) => briefOuvert[k]).map(([k, label]) => (
                  <span key={k} className="badge badge-info">{label}</span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {clientLead && (
        <CreateClientModal
          lead={clientLead}
          brief={briefDe(clientLead) || null}
          onClose={() => setClientLead(null)}
          onCreated={async (c) => {
            // Le lead devient client, puis on ouvre sa fiche avec le devis prérempli
            if (clientLead._source === 'leads') {
              await fetch('/api/leads', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: clientLead.id, statut: 'client' }),
              }).catch(() => {})
            }
            router.push(`/clients/${c.id}?devis=1`)
          }}
        />
      )}
    </div>
  )
}
