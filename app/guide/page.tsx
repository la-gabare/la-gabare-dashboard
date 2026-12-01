import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export const metadata = { title: 'Guide · La Gabare' }

// Le parcours d'un domaine, étape par étape, en langage simple : pour ne jamais se demander « je fais quoi maintenant ? »
const etapes = [
  {
    titre: '1. Trouver un domaine à démarcher',
    ou: 'Pipeline',
    href: '/pipeline',
    quoi: 'Chaque ligne est un domaine viticole repéré, avec sa maquette de site déjà prête.',
    faire: ['Ouvrir un domaine « prêt »', 'Regarder la maquette', 'Cliquer sur « Envoyer la maquette » (rien ne part sans votre clic)'],
  },
  {
    titre: '2. Envoyer plusieurs mails d\'un coup',
    ou: 'Campagne',
    href: '/campagne',
    quoi: 'Pour contacter beaucoup de domaines d\'une même zone, avec le même mail personnalisé.',
    faire: ['Choisir la liste de domaines', 'Relire le mail', 'Lancer l\'envoi'],
  },
  {
    titre: '3. Répondre à un vigneron intéressé',
    ou: 'Demandes',
    href: '/leads',
    quoi: 'Dès qu\'un vigneron répond, remplit le formulaire ou prend rendez-vous, il apparaît ici.',
    faire: ['Lire sa demande', 'Lui répondre ou le rappeler', 'Il veut juste un prix : « Faire un devis » (il reste prospect)', 'Il a dit oui : « Il a dit oui : créer le client »'],
  },
  {
    titre: '4. Faire signer : devis et paiement',
    ou: 'Clients › fiche du client',
    href: '/clients',
    quoi: 'Le devis part par mail, le vigneron l\'accepte en ligne, puis paie l\'acompte. Les relances sont automatiques. Un prospect qui accepte son devis devient client tout seul.',
    faire: ['Vérifier le devis', 'L\'envoyer', 'Attendre le paiement : le client passe « actif » tout seul'],
  },
  {
    titre: '5. Fabriquer le site',
    ou: 'Clients › fiche du client › Projet',
    href: '/clients',
    quoi: 'Le vigneron fournit ses textes et photos, vous envoyez la maquette, il valide, puis on met en ligne.',
    faire: ['Envoyer la maquette', 'Attendre sa validation', 'Cliquer sur « Le site est en ligne »'],
  },
  {
    titre: '6. Accompagner chaque mois',
    ou: 'Contenu',
    href: '/contenu',
    quoi: 'Chaque mois, des articles, posts et newsletters sont préparés pour le client. Vous les relisez, ils partent.',
    faire: ['Ouvrir Contenu', 'Valider ou corriger les brouillons', 'Le client est prévenu automatiquement'],
  },
]

const questions = [
  ['Je ne sais pas par où commencer', 'Allez sur « Aujourd\'hui » : la grande carte en haut vous donne la prochaine action.'],
  ['Où est un client précis ?', 'Menu Clients, puis cliquez sur son nom : tout (devis, paiements, site, contenu) est dans sa fiche.'],
  ['Un mail est-il parti sans que je le sache ?', 'Non. Aucun mail à un prospect ne part sans un clic de votre part.'],
  ['J\'ai fait une erreur', 'Ne paniquez pas : la plupart des actions se corrigent. En cas de doute, ouvrez une session dans Harness Maxxing et demandez.'],
]

export default function Guide() {
  return (
    <div className="container-dashboard">
      <div className="page-head">
        <div>
          <h1 className="page-title">Le guide</h1>
          <p className="page-sub">Le chemin d&apos;un vigneron, de la première prise de contact au suivi mensuel. Suivez les étapes dans l&apos;ordre.</p>
        </div>
      </div>

      <div className="space-y-4">
        {etapes.map((e) => (
          <div key={e.titre} className="card">
            <div className="flex flex-wrap justify-between gap-2">
              <h2 className="section-title">{e.titre}</h2>
              <span className="badge badge-neutral">Où : {e.ou}</span>
            </div>
            <p className="text-sm text-[var(--ink-soft)] mt-1">{e.quoi}</p>
            <ul className="mt-3 space-y-1 text-sm">
              {e.faire.map((f) => (
                <li key={f} className="flex gap-2"><span className="text-wine">✓</span>{f}</li>
              ))}
            </ul>
            <Link href={e.href} className="btn-secondary mt-4">Ouvrir <ArrowRight size={14} /></Link>
          </div>
        ))}
      </div>

      <h2 className="section-title mt-8 mb-3">Questions fréquentes</h2>
      <div className="grid md:grid-cols-2 gap-4">
        {questions.map(([q, r]) => (
          <div key={q} className="card !p-4">
            <p className="font-semibold text-sm">{q}</p>
            <p className="text-sm text-[var(--ink-soft)] mt-1">{r}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
