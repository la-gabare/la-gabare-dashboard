import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const MAX_IMAGES = 10

// Valide `images` (galerie) : 0 à 10 URLs http(s). Retire la clé si absente/nulle
// (la colonne peut ne pas exister encore). Renvoie un message d'erreur sinon.
function nettoyerImages(body: Record<string, unknown>): string | null {
  if (!('images' in body)) return null
  const v = body.images
  if (v === null || v === undefined) {
    delete body.images
    return null
  }
  if (!Array.isArray(v) || v.length > MAX_IMAGES) return `images : tableau de ${MAX_IMAGES} URLs maximum`
  const urls: string[] = []
  for (const u of v) {
    if (typeof u !== 'string' || !/^https?:\/\//i.test(u) || u.length > 1000) return 'images : URL http(s) invalide'
    urls.push(u)
  }
  body.images = urls
  return null
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const erreurImages = nettoyerImages(body)
  if (erreurImages) return NextResponse.json({ error: erreurImages }, { status: 400 })

  const { data, error } = await supabaseAdmin
    .from('articles')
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
  const erreurImages = nettoyerImages(fields)
  if (erreurImages) return NextResponse.json({ error: erreurImages }, { status: 400 })

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 })
  }

  const { data, error } = await supabaseAdmin
    .from('articles')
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
    .from('articles')
    .delete()
    .eq('id', id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  return NextResponse.json({ success: true })
}
