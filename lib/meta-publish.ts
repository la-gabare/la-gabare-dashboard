import 'server-only'

// Instagram accounts are connected through Facebook Login for Business
// (unified login): everything goes through graph.facebook.com and the
// Instagram account is addressed by its numeric id.
const FB_GRAPH = 'https://graph.facebook.com/v21.0'

type SocialAccount = {
  instagram_business_account_id: string | null
  facebook_page_id: string | null
  access_token: string
}

type Post = {
  id: number
  format?: string | null
  media_url?: string | null
  media_urls?: string[] | null
  contenu?: string | null
}

const isVideoUrl = (url: string) => /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(url)

async function graphPost(base: string, path: string, body: Record<string, unknown>) {
  const res = await fetch(`${base}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok || data.error) {
    throw new Error(data.error?.message || `Graph API error on ${path}`)
  }
  return data
}

// Instagram processes every media container asynchronously (downloading the
// image/video, transcoding video) — publishing right after creation fails
// with "Media ID is not available" even for photos. Poll until it reports
// FINISHED before calling media_publish.
async function waitUntilReady(containerId: string, accessToken: string) {
  const maxAttempts = 8
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise((r) => setTimeout(r, 2000))
    const statusRes = await fetch(
      `${FB_GRAPH}/${containerId}?fields=status_code&access_token=${accessToken}`
    )
    const statusData = await statusRes.json()
    if (statusData.status_code === 'FINISHED') return
    if (statusData.status_code === 'ERROR') {
      throw new Error('Le traitement du média a échoué côté Instagram')
    }
  }
  throw new Error('PROCESSING')
}

async function publishInstagramPhoto(account: SocialAccount, post: Post) {
  const created = await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media`, {
    image_url: post.media_url,
    caption: post.contenu || '',
    access_token: account.access_token,
  })
  await waitUntilReady(created.id, account.access_token)
  await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media_publish`, {
    creation_id: created.id,
    access_token: account.access_token,
  })
}

async function publishInstagramStory(account: SocialAccount, post: Post) {
  const mediaField = isVideoUrl(post.media_url || '')
    ? { video_url: post.media_url }
    : { image_url: post.media_url }
  const created = await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media`, {
    ...mediaField,
    media_type: 'STORIES',
    access_token: account.access_token,
  })
  await waitUntilReady(created.id, account.access_token)
  await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media_publish`, {
    creation_id: created.id,
    access_token: account.access_token,
  })
}

async function publishInstagramCarousel(account: SocialAccount, post: Post) {
  const urls = post.media_urls || []
  if (urls.length < 2) {
    throw new Error('Un carrousel nécessite au moins 2 images (media_urls)')
  }
  const itemIds: string[] = []
  for (const url of urls) {
    const item = await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media`, {
      image_url: url,
      is_carousel_item: true,
      access_token: account.access_token,
    })
    await waitUntilReady(item.id, account.access_token)
    itemIds.push(item.id)
  }
  const parent = await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media`, {
    media_type: 'CAROUSEL',
    children: itemIds.join(','),
    caption: post.contenu || '',
    access_token: account.access_token,
  })
  await waitUntilReady(parent.id, account.access_token)
  await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media_publish`, {
    creation_id: parent.id,
    access_token: account.access_token,
  })
}

async function publishInstagramReel(account: SocialAccount, post: Post) {
  const created = await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media`, {
    video_url: post.media_url,
    caption: post.contenu || '',
    media_type: 'REELS',
    share_to_feed: true,
    access_token: account.access_token,
  })
  await waitUntilReady(created.id, account.access_token)
  await graphPost(FB_GRAPH, `${account.instagram_business_account_id}/media_publish`, {
    creation_id: created.id,
    access_token: account.access_token,
  })
}

async function publishFacebookPhoto(account: SocialAccount, post: Post) {
  if (!account.facebook_page_id) return
  await graphPost(FB_GRAPH, `${account.facebook_page_id}/photos`, {
    url: post.media_url,
    caption: post.contenu || '',
    access_token: account.access_token,
  })
}

async function publishFacebookVideo(account: SocialAccount, post: Post) {
  if (!account.facebook_page_id) return
  await graphPost(FB_GRAPH, `${account.facebook_page_id}/videos`, {
    file_url: post.media_url,
    description: post.contenu || '',
    access_token: account.access_token,
  })
}

export async function publishPostToMeta(account: SocialAccount, post: Post) {
  const format = post.format || 'photo'

  if (account.instagram_business_account_id) {
    if (format === 'story') await publishInstagramStory(account, post)
    else if (format === 'video') await publishInstagramReel(account, post)
    else if (format === 'carrousel') await publishInstagramCarousel(account, post)
    else await publishInstagramPhoto(account, post)
  }

  // Facebook Page publishing runs independent of Instagram (skipped silently
  // if no page is connected). Route by the actual file type, not just the
  // format label — a "story" can be a video now that direct video uploads
  // are supported, and sending a video through the photos endpoint fails.
  if (format === 'video' || isVideoUrl(post.media_url || '')) await publishFacebookVideo(account, post)
  else await publishFacebookPhoto(account, post)
}
