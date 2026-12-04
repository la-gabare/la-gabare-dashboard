import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { getClientFromRequest } from '@/lib/auth-client'
import { withCors, corsPreflight } from '@/lib/cors'
import { estCarrousel, imagesDuPost } from '@/lib/carrousel-media'

export async function OPTIONS() {
  return corsPreflight()
}

export async function POST(req: NextRequest) {
  const result = await getClientFromRequest(req)
  if ('error' in result) {
    return withCors(NextResponse.json({ error: result.error }, { status: result.status }))
  }
  const { client } = result

  // `url` (facultatif) : retire UNE image d'un carrousel ; sans `url`, tout est retiré.
  const { post_id: postId, url } = await req.json()

  if (!postId) {
    return withCors(NextResponse.json({ error: 'post_id is required' }, { status: 400 }))
  }

  const { data: post } = await supabaseAdmin
    .from('posts')
    .select('*')
    .eq('id', postId)
    .single()

  if (!post || post.client_id !== client.id) {
    return withCors(NextResponse.json({ error: 'Post not found for this client' }, { status: 404 }))
  }

  if (post.status === 'publie') {
    return withCors(NextResponse.json({ error: 'Ce post est déjà publié, la photo ne peut plus être retirée.' }, { status: 400 }))
  }

  const champs: Record<string, unknown> = { media_url: null, status: 'brouillon' }
  if ('media_urls' in post) champs.media_urls = null
  if (url && estCarrousel(post)) {
    const actuelles = imagesDuPost(post)
    if (!actuelles.includes(url)) {
      return withCors(NextResponse.json({ error: 'Image introuvable dans ce carrousel' }, { status: 404 }))
    }
    const reste = actuelles.filter((u) => u !== url)
    if (reste.length > 0) {
      champs.media_url = reste[0]
      champs.media_urls = reste
      // Un post programmé qui passe sous 2 images repasse en « média reçu » (à reprogrammer).
      champs.status = reste.length < 2 && post.status === 'programme' ? 'media_recu' : post.status
    }
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('posts')
    .update(champs)
    .eq('id', postId)
    .select()
    .single()

  if (updateError) {
    return withCors(NextResponse.json({ error: updateError.message }, { status: 400 }))
  }

  return withCors(NextResponse.json(updated))
}
