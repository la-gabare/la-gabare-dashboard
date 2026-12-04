import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { getClientFromRequest } from '@/lib/auth-client'
import { withCors, corsPreflight } from '@/lib/cors'
import { estCarrousel, imagesDuPost, MAX_CARROUSEL } from '@/lib/carrousel-media'

export async function OPTIONS() {
  return corsPreflight()
}

// Called after the browser finishes a direct-to-storage upload (see
// client-media-init) to point the post at the uploaded file.
export async function POST(req: NextRequest) {
  const result = await getClientFromRequest(req)
  if ('error' in result) {
    return withCors(NextResponse.json({ error: result.error }, { status: result.status }))
  }
  const { client } = result

  const { post_id: postId, path } = await req.json()

  if (!postId || !path) {
    return withCors(NextResponse.json({ error: 'post_id and path are required' }, { status: 400 }))
  }

  const { data: post } = await supabaseAdmin
    .from('posts')
    .select('*')
    .eq('id', postId)
    .single()

  if (!post || post.client_id !== client.id) {
    return withCors(NextResponse.json({ error: 'Post not found for this client' }, { status: 404 }))
  }

  const { data: publicUrlData } = supabaseAdmin.storage.from('client-media').getPublicUrl(path)

  const champs: Record<string, unknown> = { media_url: publicUrlData.publicUrl, status: 'media_recu' }
  if (estCarrousel(post)) {
    const actuelles = imagesDuPost(post)
    if (actuelles.length >= MAX_CARROUSEL) {
      return withCors(NextResponse.json({ error: `Un carrousel contient ${MAX_CARROUSEL} images au maximum.` }, { status: 400 }))
    }
    const liste = [...actuelles, publicUrlData.publicUrl]
    champs.media_urls = liste
    champs.media_url = liste[0]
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
