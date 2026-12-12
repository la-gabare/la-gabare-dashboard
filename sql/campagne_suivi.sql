-- Suivi des ouvertures et des clics de la campagne de présentation (pixel invisible + lien redirigé par l'admin).
-- À exécuter une fois dans Supabase > SQL Editor, AVANT de publier le code qui en dépend.
alter table campagne_destinataires add column if not exists suivi_token uuid not null default gen_random_uuid();
alter table campagne_destinataires add column if not exists suivi boolean not null default false;
create unique index if not exists campagne_destinataires_suivi_token_idx on campagne_destinataires (suivi_token);

create table if not exists campagne_evenements (
  id bigint generated always as identity primary key,
  destinataire_id bigint not null references campagne_destinataires(id) on delete cascade,
  type text not null check (type in ('ouverture', 'clic')),
  cree_le timestamptz not null default now(),
  agent text
);
create index if not exists campagne_evenements_dest_idx on campagne_evenements (destinataire_id, type);

alter table campagne_evenements enable row level security;
grant all on table campagne_evenements to service_role;
grant usage, select on all sequences in schema public to service_role;
