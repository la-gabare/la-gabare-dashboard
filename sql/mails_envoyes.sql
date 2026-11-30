-- Historique des e-mails envoyés par l'admin (affiché sur la fiche du client, par adresse du destinataire).
-- À exécuter une fois dans Supabase > SQL Editor, AVANT de publier le code qui en dépend.
-- Seuls les mails envoyés à partir de la publication y figurent.

create table if not exists mails_envoyes (
  id bigint generated always as identity primary key,
  destinataire text not null,
  objet text not null,
  html text not null,
  statut text not null default 'envoye' check (statut in ('envoye', 'echec')),
  erreur text,
  created_at timestamptz not null default now()
);

create index if not exists mails_envoyes_dest_idx on mails_envoyes (lower(destinataire), created_at desc);

alter table mails_envoyes enable row level security;

GRANT ALL ON TABLE mails_envoyes TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
