import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const REDIRECT_BASE = 'https://la-gabare.fr/espace-client.html'
const REDIRECT_URI = 'https://admin.la-gabare.fr/api/meta-oauth-callback'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const oauthError = searchParams.get('error')

  const echec = (raison: string) =>
    NextResponse.redirect(`${REDIRECT_BASE}?social_connect=error&raison=${encodeURIComponent(raison.slice(0, 200))}`)

  if (oauthError || !code || !state) {
    return echec(`retour Meta incomplet : error=${oauthError || '-'} ${searchParams.get('error_description') || ''} code=${code ? 'oui' : 'non'} state=${state ? 'oui' : 'non'}`)
  }

  // Identify the client from the state param (their Supabase access token)
  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(state)
  if (userError || !userData.user?.email) {
    return echec(`session non reconnue : ${userError?.message || 'pas d\'e-mail'}`)
  }

  const { data: clients } = await supabaseAdmin
    .from('clients')
    .select('id')
    .eq('email_contact', userData.user.email)
    .order('created_at', { ascending: false })
    .limit(1)

  const client = clients?.[0]
  if (!client) {
    return echec(`aucun client avec l'e-mail ${userData.user.email}`)
  }

  const appId = process.env.META_APP_ID
  const appSecret = process.env.META_APP_SECRET
  const GRAPH = 'https://graph.facebook.com/v21.0'

  try {
    // 1. Exchange the authorization code for a Facebook user token
    const tokenRes = await fetch(`${GRAPH}/oauth/access_token?` + new URLSearchParams({
      client_id: appId!,
      client_secret: appSecret!,
      redirect_uri: REDIRECT_URI,
      code,
    }))
    const tokenData = await tokenRes.json()
    if (!tokenData.access_token) {
      throw new Error(tokenData.error?.message || 'No access token returned')
    }

    // 2. Exchange for a long-lived token (~60 days; stays short-lived if Meta refuses)
    const longRes = await fetch(`${GRAPH}/oauth/access_token?` + new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: appId!,
      client_secret: appSecret!,
      fb_exchange_token: tokenData.access_token,
    }))
    const longData = await longRes.json()
    const token: string = longData.access_token || tokenData.access_token

    // 3. Find the Instagram account the client picked in the login dialog:
    // it is listed in the granular scopes of the token (instagram_basic target_ids).
    const dbgRes = await fetch(`${GRAPH}/debug_token?` + new URLSearchParams({
      input_token: token,
      access_token: `${appId}|${appSecret}`,
    }))
    const dbg = await dbgRes.json()
    const granular: { scope: string; target_ids?: string[] }[] = dbg.data?.granular_scopes || []
    let igId: string | undefined =
      granular.find((g) => g.scope === 'instagram_content_publish')?.target_ids?.[0] ||
      granular.find((g) => g.scope === 'instagram_basic')?.target_ids?.[0] ||
      granular.find((g) => g.scope.startsWith('instagram') && g.target_ids?.length)?.target_ids?.[0]
    const essais: string[] = []

    // Fallback 0: the unified-login token is "Instagram compatible": ask Instagram who it is.
    if (!igId) {
      const r = await (await fetch(`https://graph.instagram.com/v21.0/me?fields=user_id,username&access_token=${token}`)).json()
      igId = r.user_id || r.id
      essais.push(`igme=${r.error?.message || (igId ? 'ok' : 'vide')}`)
    }
    if (!igId) {
      const r = await (await fetch(`${GRAPH}/me?fields=id,name&access_token=${token}`)).json()
      essais.push(`fbme=${r.error?.message || `${r.name || ''}#${r.id || ''}`}`)
    }

    // Fallback 1: Instagram account linked to a Facebook Page
    if (!igId) {
      const r = await (await fetch(`${GRAPH}/me/accounts?fields=instagram_business_account&access_token=${token}`)).json()
      igId = r.data?.find((p: { instagram_business_account?: { id: string } }) => p.instagram_business_account)?.instagram_business_account?.id
      essais.push(`pages=${r.error?.message || (r.data || []).length}`)
    }
    // Fallback 2: Instagram accounts owned by the business portfolio picked in the dialog
    if (!igId) {
      const biz = await (await fetch(`${GRAPH}/me/businesses?fields=id&access_token=${token}`)).json()
      essais.push(`portefeuilles=${biz.error?.message || (biz.data || []).length}`)
      for (const b of biz.data || []) {
        for (const edge of ['instagram_business_accounts', 'owned_instagram_accounts']) {
          const r = await (await fetch(`${GRAPH}/${b.id}/${edge}?fields=id,username&access_token=${token}`)).json()
          essais.push(`${edge}=${r.error?.message || (r.data || []).length}`)
          if (r.data?.[0]?.id) { igId = r.data[0].id; break }
        }
        if (igId) break
      }
    }
    if (!igId) {
      const vus = granular.map((g) => `${g.scope}(${g.target_ids?.length || 0})`).join(',')
      throw new Error(`Aucun compte Instagram autorisé dans la connexion. droits=[${vus}] ${essais.join(' ')}`)
    }

    // 4. Store the connection (no Facebook Page involved).
    await supabaseAdmin.from('client_social_accounts').delete().eq('client_id', client.id)
    const { error: insertError } = await supabaseAdmin.from('client_social_accounts').insert({
      client_id: client.id,
      facebook_page_id: null,
      facebook_page_name: null,
      instagram_business_account_id: String(igId),
      access_token: token,
      connected_at: new Date().toISOString(),
    })
    if (insertError) throw new Error(insertError.message)

    return NextResponse.redirect(`${REDIRECT_BASE}?social_connect=success`)
  } catch (err) {
    console.error('Instagram OAuth callback error:', err)
    const raison = (err instanceof Error ? err.message : 'inconnue').slice(0, 450)
    return NextResponse.redirect(`${REDIRECT_BASE}?social_connect=error&raison=${encodeURIComponent(raison)}`)
  }
}
