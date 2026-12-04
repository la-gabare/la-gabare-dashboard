-- Images multiples : carrousels (posts) et galerie d'articles.
-- Additif et sans risque : deux colonnes facultatives, rien n'est supprimé ni modifié.
-- posts.media_url / articles.image_url restent l'image principale (= première image).
ALTER TABLE posts ADD COLUMN IF NOT EXISTS media_urls text[];
ALTER TABLE articles ADD COLUMN IF NOT EXISTS images text[];
