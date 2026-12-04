import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const MAX_IMAGES = 10

// Valide media_urls : tableau de 0 à 10 URLs http(s). Retire la clé si absente
// (la colonne peut ne pas exister encore). Renvoie un message d'erreur sinon.
function nettoyerMediaUrls(body: Record<string, unknown>): string | null {
  if (!('media_urls' in body)) return null
  const v = body.media_urls
  if (v === null || v === undefined) {
    delete body.media_urls
    return null
  }
  if (!Array.isArray(v) || v.length > MAX_IMAGES) return `media_urls : tableau de ${MAX_IMAGES} URLs maximum`
  const urls: string[] = []
  for (const u of v) {
    if (typeof u !== 'string' || !/^https?:\/\//i.test(u) || u.length > 1000) return 'media_urls : URL http(s) invalide'
    urls.push(u)
  }
  body.media_urls = urls
  return null
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const erreurUrls = nettoyerMediaUrls(body)
  if (erreurUrls) return NextResponse.json({ error: erreurUrls }, { status: 400 })

  const { data, error } = await supabaseAdmin
    .from('posts')
    .insert([body])
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json(data)
}

export async function PATCH(req: NextRequest) {
  const body = await req.json()
  const { id, ...fields } = body
  const erreurUrls = nettoyerMediaUrls(fields)
  if (erreurUrls) return NextResponse.json({ error: erreurUrls }, { status: 400 })

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 })
  }

  const { data, error } = await supabaseAdmin
    .from('posts')
    .update(fields)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json(data)
}

export async function DELETE(req: NextRequest) {
  const body = await req.json()
  const { id } = body

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 })
  }

  const { error } = await supabaseAdmin
    .from('posts')
    .delete()
    .eq('id', id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ success: true })
}
