-- Campagne : suivi des relances et des réponses. À exécuter une fois dans Supabase > SQL Editor, AVANT de publier le code qui en dépend.
-- Ajoute les statuts « a_repondu » et « rdv », le nombre de relances envoyées et la date de la dernière.
-- Aucune ligne existante n'est modifiée (relances = 0 pour tous).

alter table campagne_destinataires add column if not exists relances smallint not null default 0;
alter table campagne_destinataires add column if not exists derniere_relance_le timestamptz;

alter table campagne_destinataires drop constraint if exists campagne_destinataires_statut_check;
alter table campagne_destinataires add constraint campagne_destinataires_statut_check
  check (statut in ('a_contacter', 'envoye', 'refus', 'erreur', 'a_repondu', 'rdv'));

alter table campagne_destinataires drop constraint if exists campagne_destinataires_relances_check;
alter table campagne_destinataires add constraint campagne_destinataires_relances_check check (relances between 0 and 2);

create index if not exists campagne_destinataires_relance_idx on campagne_destinataires (derniere_relance_le);
