import { NextRequest, NextResponse } from 'next/server'
import { enregistrerEvenement } from '@/lib/suivi-campagne-serveur'
import { LIEN_AUDIT } from '@/lib/mail-presentation'

export const dynamic = 'force-dynamic'

// Lien du mail : le clic est noté puis le visiteur arrive sur la page de l'audit gratuit.
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  await enregistrerEvenement(token, 'clic', req.headers.get('user-agent'))
  return NextResponse.redirect(LIEN_AUDIT, 302)
}
