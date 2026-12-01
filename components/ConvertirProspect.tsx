'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { UserPlus, FileText } from 'lucide-react'
import CreateClientModal from '@/components/CreateClientModal'
import type { Lead } from '@/lib/types'

// Prospection « push » : même bouton « Client + devis » que pour un lead du formulaire.
// « Faire un devis » : fiche au statut « devis », le prospect reste dans le Pipeline (Devis en cours) jusqu'à l'acceptation.
// « Il a dit oui » : vrai client tout de suite, le prospect quitte le Pipeline. Les deux ouvrent la fiche sur le devis.
export default function ConvertirProspect({ prospect }: { prospect: { id: number; nom: string; appellation?: string } }) {
  const router = useRouter()
  const [ouvert, setOuvert] = useState<null | 'devis' | 'client'>(null)
  const source: Partial<Lead> = { nom: prospect.nom, domaine: prospect.nom, appellation: prospect.appellation }

  return (
    <>
      <button
        onClick={(e) => { e.stopPropagation(); setOuvert('devis') }}
        title="Il veut un devis mais n'a pas encore dit oui : il reste dans le Pipeline"
        className="btn-secondary !py-1 !px-3 !text-xs"
      >
        <FileText size={14} />
        <span>Faire un devis</span>
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); setOuvert('client') }}
        title="Le vigneron a accepté : créer le client et préparer son devis"
        className="btn-primary !py-1 !px-3 !text-xs"
      >
        <UserPlus size={14} />
        <span>Il a dit oui : créer le client</span>
      </button>
      {ouvert && (
        <CreateClientModal
          lead={source as Lead}
          devisSeulement={ouvert === 'devis'}
          onClose={() => setOuvert(null)}
          onCreated={async (c) => {
            await fetch('/api/prospects/lier', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ type: 'client', id: c.id, prospect_id: prospect.id, lier: true }),
            }).catch(() => {})
            await fetch('/api/prospects', {
              method: 'PATCH', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: prospect.id, stade: c.statut === 'devis' ? 'lead' : 'client' }),
            }).catch(() => {})
            router.push(`/clients/${c.id}?devis=1`)
          }}
        />
      )}
    </>
  )
}
