// Gestion des images multiples d'un post carrousel (colonne posts.media_urls).
// Compatible avec les anciens posts : sans media_urls, on repart de media_url.
export const MAX_CARROUSEL = 10

type PostMedia = { format?: string | null; media_url?: string | null; media_urls?: string[] | null }

export function estCarrousel(post: PostMedia): boolean {
  return post.format === 'carrousel'
}

// Liste actuelle des images d'un post (vide si aucune).
export function imagesDuPost(post: PostMedia): string[] {
  if (Array.isArray(post.media_urls) && post.media_urls.length > 0) return post.media_urls
  return post.media_url ? [post.media_url] : []
}
