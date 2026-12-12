import { NextRequest } from 'next/server'
import { enregistrerEvenement } from '@/lib/suivi-campagne-serveur'

export const dynamic = 'force-dynamic'

// Pixel invisible : une image de 1 pixel transparent, l'ouverture est notée au passage.
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  await enregistrerEvenement(token, 'ouverture', req.headers.get('user-agent'))
  return new Response(GIF, { headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, max-age=0' } })
}
