'use client'

import { useEffect, useState } from 'react'

type Mail = { id: number; destinataire: string; objet: string; html: string; statut: 'envoye' | 'echec'; erreur: string | null; created_at: string }

export default function HistoriqueMails({ client }: { client: { id: number } }) {
  const [mails, setMails] = useState<Mail[]>([])
  const [absente, setAbsente] = useState(false)
  const [ouvert, setOuvert] = useState<number | null>(null)

  useEffect(() => {
    fetch(`/api/mails?client_id=${client.id}`).then((r) => r.json()).then((d) => { setMails(d.mails || []); setAbsente(!!d.table_absente) }).catch(() => {})
  }, [client.id])

  return (
    <div className="card">
      <h2 className="text-xl font-bold mb-1">Mails envoyés</h2>
      <p className="text-sm text-gray-500 mb-4">Historique des mails envoyés à ce client depuis l&apos;admin (devis, relances, liens de paiement…).</p>
      {absente ? (
        <p className="text-sm text-yellow-700">L&apos;historique n&apos;est pas encore activé (fichier sql/mails_envoyes.sql à exécuter dans Supabase).</p>
      ) : mails.length === 0 ? (
        <p className="text-sm text-gray-400">Aucun mail enregistré pour l&apos;instant.</p>
      ) : (
        <div className="space-y-2">
          {mails.map((m) => (
            <div key={m.id} className="border rounded-lg p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <div className="flex-1 min-w-[200px]">
                  <div className="font-medium">{m.objet}</div>
                  <div className="text-xs text-gray-500">
                    {new Date(m.created_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })} · à {m.destinataire}
                  </div>
                </div>
                <span className={`badge ${m.statut === 'envoye' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{m.statut === 'envoye' ? 'Envoyé' : 'Échec'}</span>
                <button onClick={() => setOuvert(ouvert === m.id ? null : m.id)} className="text-xs px-3 py-1 rounded bg-gray-200 hover:bg-gray-300">{ouvert === m.id ? 'Masquer' : 'Voir le mail'}</button>
              </div>
              {m.erreur && <p className="text-xs text-red-700 mt-1">Erreur : {m.erreur}</p>}
              {ouvert === m.id && <iframe title={m.objet} sandbox="" srcDoc={m.html} className="w-full h-96 mt-2 border rounded bg-white" />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
