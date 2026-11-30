import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

export const dynamic = 'force-dynamic'

// Historique des mails envoyés à l'adresse du client (dashboard, protégé par l'authentification de l'admin)
export async function GET(req: NextRequest) {
  const clientId = Number(req.nextUrl.searchParams.get('client_id'))
  if (!clientId) return NextResponse.json({ error: 'client_id requis' }, { status: 400 })
  const { data: client } = await supabaseAdmin.from('clients').select('email_contact').eq('id', clientId).single()
  const email = String(client?.email_contact || '').trim()
  if (!email) return NextResponse.json({ mails: [] })
  const { data, error } = await supabaseAdmin.from('mails_envoyes').select('id, destinataire, objet, html, statut, erreur, created_at')
    .ilike('destinataire', email).order('created_at', { ascending: false }).limit(50)
  // Table pas encore créée (sql/mails_envoyes.sql) : liste vide plutôt qu'une erreur
  if (error) return NextResponse.json({ mails: [], table_absente: true })
  return NextResponse.json({ mails: data || [] })
}
