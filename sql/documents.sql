-- Coffre des documents administratifs (04/12/2026) — à lancer dans Supabase › SQL Editor, AVANT de publier le code.
-- Ne supprime aucune donnée. Peut être relancé sans risque.
-- Les fichiers sont dans un espace PRIVÉ (aucun lien public) : seul l'admin (mot de passe) y accède, via des liens qui expirent en 1 minute.

CREATE TABLE IF NOT EXISTS public.documents_admin (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom        text NOT NULL,
  categorie  text NOT NULL DEFAULT 'autre',
  note       text,
  chemin     text NOT NULL UNIQUE,
  taille     bigint,
  type_mime  text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.documents_admin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.documents_admin FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.documents_admin TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('documents-admin', 'documents-admin', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 52428800;
