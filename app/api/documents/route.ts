import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { BUCKET_DOCUMENTS, TAILLE_MAX_DOCUMENT, cheminDocument, estCategorie } from '@/lib/documents'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const COLONNES = 'id, nom, categorie, note, taille, type_mime, created_at'
const ABSENT = 'Coffre absent : exécutez sql/documents.sql dans Supabase'

// Protégé par le mot de passe de l'admin (middleware). Les fichiers sont dans un espace privé.
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('telecharger')
  if (id) {
    const { data: doc } = await supabaseAdmin.from('documents_admin').select('chemin, nom').eq('id', id).single()
    if (!doc) return NextResponse.json({ error: 'Document introuvable' }, { status: 404 })
    const { data, error } = await supabaseAdmin.storage.from(BUCKET_DOCUMENTS).createSignedUrl(doc.chemin, 60, { download: doc.chemin.split('/').pop() })
    if (error || !data) return NextResponse.json({ error: 'Lien impossible' }, { status: 500 })
    return NextResponse.json({ url: data.signedUrl })
  }
  const { data, error } = await supabaseAdmin.from('documents_admin').select(COLONNES).order('created_at', { ascending: false }).limit(1000)
  if (error) return NextResponse.json({ error: ABSENT }, { status: 404 })
  return NextResponse.json({ documents: data })
}

// { action:'preparer', fichier, taille }                  -> adresse d'envoi directe (évite la limite de 4,5 Mo de Vercel)
// { action:'enregistrer', id, chemin, nom, categorie, note, taille, type } -> inscrit le fichier envoyé dans la liste
// { action:'supprimer', id }
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))

  if (b.action === 'preparer') {
    if (typeof b.fichier !== 'string' || !Number.isFinite(b.taille) || b.taille <= 0 || b.taille > TAILLE_MAX_DOCUMENT) {
      return NextResponse.json({ error: 'Fichier invalide ou trop gros (50 Mo maximum)' }, { status: 400 })
    }
    const id = randomUUID()
    const chemin = cheminDocument(b.fichier, id)
    if (!chemin) return NextResponse.json({ error: 'Type de fichier non accepté (PDF, images, Word, Excel, texte, zip)' }, { status: 400 })
    const { data, error } = await supabaseAdmin.storage.from(BUCKET_DOCUMENTS).createSignedUploadUrl(chemin)
    if (error || !data) return NextResponse.json({ error: ABSENT }, { status: 404 })
    return NextResponse.json({ id, chemin: data.path, token: data.token })
  }

  if (b.action === 'enregistrer') {
    const nom = typeof b.nom === 'string' ? b.nom.trim().slice(0, 200) : ''
    // le chemin doit être celui préparé pour cet identifiant : on ne peut pas inscrire un autre fichier du coffre
    if (!nom || typeof b.id !== 'string' || typeof b.chemin !== 'string' || !b.chemin.startsWith(`${b.id}/`) || b.chemin.includes('..')) {
      return NextResponse.json({ error: 'Données invalides' }, { status: 400 })
    }
    const { error } = await supabaseAdmin.from('documents_admin').insert({
      id: b.id, nom, chemin: b.chemin,
      categorie: estCategorie(b.categorie) ? b.categorie : 'autre',
      note: typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 500) : null,
      taille: Number.isFinite(b.taille) ? b.taille : null,
      type_mime: typeof b.type === 'string' ? b.type.slice(0, 100) : null,
    })
    return error ? NextResponse.json({ error: 'Enregistrement impossible' }, { status: 500 }) : NextResponse.json({ ok: true })
  }

  if (b.action === 'supprimer') {
    if (typeof b.id !== 'string') return NextResponse.json({ error: 'id invalide' }, { status: 400 })
    const { data: doc } = await supabaseAdmin.from('documents_admin').select('chemin').eq('id', b.id).single()
    if (!doc) return NextResponse.json({ error: 'Document introuvable' }, { status: 404 })
    await supabaseAdmin.storage.from(BUCKET_DOCUMENTS).remove([doc.chemin])
    const { error } = await supabaseAdmin.from('documents_admin').delete().eq('id', b.id)
    return error ? NextResponse.json({ error: 'Suppression impossible' }, { status: 500 }) : NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Action inconnue' }, { status: 400 })
}
