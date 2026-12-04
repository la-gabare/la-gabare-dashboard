import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { getClientFromRequest } from '@/lib/auth-client'
import { withCors, corsPreflight } from '@/lib/cors'

export async function OPTIONS() {
  return corsPreflight()
}

// Le client retire lui-même la connexion Instagram : l'identifiant du compte et le jeton sont supprimés.
export async function POST(req: NextRequest) {
  const result = await getClientFromRequest(req)
  if ('error' in result) {
    return withCors(NextResponse.json({ error: result.error }, { status: result.status }))
  }
  const { client } = result

  const { error } = await supabaseAdmin
    .from('client_social_accounts')
    .delete()
    .eq('client_id', client.id)

  if (error) {
    return withCors(NextResponse.json({ error: error.message }, { status: 400 }))
  }
  return withCors(NextResponse.json({ ok: true }))
}
