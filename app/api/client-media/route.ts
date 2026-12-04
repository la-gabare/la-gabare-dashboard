import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { getClientFromRequest } from '@/lib/auth-client'
import { withCors, corsPreflight } from '@/lib/cors'
import { estCarrousel, imagesDuPost, MAX_CARROUSEL } from '@/lib/carrousel-media'
import { notifier, nomClient, eurosCourt } from '@/lib/notifier'

export async function OPTIONS() {
  return corsPreflight()
}

export async function POST(req: NextRequest) {
  const result = await getClientFromRequest(req)
  if ('error' in result) {
    return withCors(NextResponse.json({ error: result.error }, { status: result.status }))
  }
  const { client } = result

  const formData = await req.formData()
  const file = formData.get('file') as File | null
  const postId = formData.get('post_id') as string | null

  if (!file || !postId) {
    return withCors(NextResponse.json({ error: 'file and post_id are required' }, { status: 400 }))
  }

  const { data: post } = await supabaseAdmin
    .from('posts')
    .select('*')
    .eq('id', postId)
    .single()

  if (!post || post.client_id !== client.id) {
    return withCors(NextResponse.json({ error: 'Post not found for this client' }, { status: 404 }))
  }

  const isImage = file.type.startsWith('image/')
  const arrayBuffer = await file.arrayBuffer()

  // Instagram's Content Publishing API only accepts JPEG for image_url, so
  // every image is normalized to JPEG. It's also cropped to the aspect ratio
  // Instagram expects for the post's format (stories are vertical, feed
  // posts are square) so what the client sends is ready to publish as-is.
  let uploadBuffer = Buffer.from(arrayBuffer)
  let contentType = file.type
  let ext = file.name.split('.').pop()

  if (isImage) {
    const [width, height] = post.format === 'story' ? [1080, 1920] : [1080, 1080]
    uploadBuffer = await sharp(uploadBuffer)
      .resize(width, height, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 90 })
      .toBuffer()
    contentType = 'image/jpeg'
    ext = 'jpg'
  }

  const path = `clients/${client.id}/posts/${postId}-${Date.now()}.${ext}`

  const { error: uploadError } = await supabaseAdmin.storage
    .from('client-media')
    .upload(path, uploadBuffer, { contentType })

  if (uploadError) {
    return withCors(NextResponse.json({ error: uploadError.message }, { status: 400 }))
  }

  const { data: publicUrlData } = supabaseAdmin.storage.from('client-media').getPublicUrl(path)

  // Carrousel : on AJOUTE l'image à la liste (2 à 10 images, toutes en 1080x1080).
  // Autres formats : l'image remplace la précédente, comme avant.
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

  await notifier({ titre: `Média reçu du vigneron — ${await nomClient(updated.client_id)}`, corps: updated.reseau ? `Publication ${updated.reseau}` : undefined, niveau: 'info', url: `https://admin.la-gabare.fr/clients/${updated.client_id}` })
  return withCors(NextResponse.json(updated))
}
