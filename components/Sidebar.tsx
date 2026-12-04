'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Target, Users, BookOpen, CheckSquare, Mail, Inbox, MapPin, HelpCircle, FolderLock } from 'lucide-react'

// Le menu suit le parcours d'un domaine : on trouve des vignerons (Vendre), puis on s'occupe de ceux qui ont signé (Suivre).
const groupes = [
  {
    titre: null,
    items: [{ icon: Home, label: 'Aujourd\'hui', court: 'Accueil', href: '/', aide: 'Ce qu\'il faut faire maintenant' }],
  },
  {
    titre: 'Vendre',
    items: [
      { icon: Target, label: 'Pipeline', court: 'Pipeline', href: '/pipeline', aide: 'Domaines à démarcher' },
      { icon: MapPin, label: 'Carte', court: 'Carte', href: '/carte', aide: 'Domaines à démarcher, par région' },
      { icon: Mail, label: 'Campagne', court: 'Campagne', href: '/campagne', aide: 'Envois de mails groupés' },
      { icon: Inbox, label: 'Demandes', court: 'Demandes', href: '/leads', aide: 'Vignerons qui ont répondu' },
    ],
  },
  {
    titre: 'Suivre',
    items: [
      { icon: Users, label: 'Clients', court: 'Clients', href: '/clients', aide: 'Devis, paiements, sites' },
      { icon: BookOpen, label: 'Contenu', court: 'Contenu', href: '/contenu', aide: 'Articles, posts, newsletters' },
      { icon: CheckSquare, label: 'Tâches', court: 'Tâches', href: '/taches', aide: 'Votre liste à faire' },
    ],
  },
  {
    titre: 'Société',
    items: [{ icon: FolderLock, label: 'Documents', court: 'Documents', href: '/documents', aide: 'Documents administratifs importants (privés)' }],
  },
]

const mobile = groupes.flatMap((g) => g.items)

export default function Sidebar() {
  const pathname = usePathname() || '/'
  const actif = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))
  const guideActif = pathname.startsWith('/guide')

  return (
    <>
      {/* Ordinateur : menu latéral */}
      <aside className="hidden md:flex w-60 glass flex-col border-r border-[var(--line)] shrink-0">
        <div className="px-5 pt-6 pb-4 flex items-center gap-3">
          <span className="h-9 w-9 rounded-xl bg-gradient-to-b from-[#8a3a44] to-wine text-white grid place-items-center font-bold text-lg shadow-sm">G</span>
          <div className="leading-tight">
            <p className="font-semibold tracking-tight">La Gabare</p>
            <p className="text-xs text-[var(--ink-mute)]">Espace de gestion</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {groupes.map((g, i) => (
            <div key={i} className={g.titre ? 'mt-5' : 'mt-2'}>
              {g.titre && (
                <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-mute)]">{g.titre}</p>
              )}
              {g.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.aide}
                  className={`group flex items-center gap-3 px-3 py-[7px] rounded-lg text-[13.5px] transition ${
                    actif(item.href)
                      ? 'bg-[var(--wine-soft)] text-wine font-semibold'
                      : 'text-[var(--ink-soft)] hover:bg-black/[0.04] hover:text-[var(--ink)]'
                  }`}
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[var(--line)]">
          <Link
            href="/guide"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
              guideActif ? 'bg-wine text-white font-semibold' : 'bg-[var(--wine-soft)] text-wine hover:bg-[#efdfe1]'
            }`}
          >
            <HelpCircle size={18} />
            <span>Je suis perdu : le guide</span>
          </Link>
        </div>
      </aside>

      {/* Téléphone : barre du haut + menu en bas */}
      <header className="md:hidden glass sticky top-0 z-30 border-b border-[var(--line)] px-4 py-3 shrink-0 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-7 w-7 rounded-lg bg-wine text-white grid place-items-center font-bold text-sm">G</span>
          <h1 className="font-bold">La Gabare</h1>
        </div>
        <Link href="/guide" className="flex items-center gap-1 text-sm font-semibold text-wine">
          <HelpCircle size={18} /> Guide
        </Link>
      </header>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 glass border-t border-[var(--line)] flex overflow-x-auto pb-[env(safe-area-inset-bottom)]">
        {mobile.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-col items-center justify-center gap-1 py-2 min-h-[56px] min-w-[76px] flex-1 text-[11px] ${
              actif(item.href) ? 'text-wine font-semibold' : 'text-[var(--ink-mute)]'
            }`}
          >
            <item.icon size={22} />
            <span>{item.court}</span>
          </Link>
        ))}
      </nav>
    </>
  )
}
