import { asPersonName, fold, kindOf, mergePeople, namedInText, normalizePersonName, type FoundPerson } from './people'

/**
 * Looks for a business's owner outside its own website.
 *
 * LinkedIn, Facebook, Instagram and the rest do not allow programs to read their pages, and block the ones that try.
 * So Meridian never opens them. It asks a search service, and reads the title and short description that the service
 * shows for each public result, the same lines a person sees on a results page.
 */
export type Hit = { title: string; url: string; content: string }
export type Business = { name: string; city: string | null; countryCode: string | null; domain: string | null; postcode?: string | null }
export type SearchProvider = { id: 'tavily' | 'brave'; search: (query: string, domains?: string[]) => Promise<Hit[]> }

export const SOCIAL_SITES = [
  'linkedin.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'tiktok.com', 'threads.net', 'threads.com', 'youtube.com',
]

export class OwnerSearchError extends Error {
  constructor(readonly kind: 'bad_key' | 'quota' | 'temporary' | 'refused', message: string) {
    super(message)
    this.name = 'OwnerSearchError'
  }
}

async function getJson(url: string, init: RequestInit, who: string): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  } catch (e) {
    throw new OwnerSearchError('temporary', `${who}: ${e instanceof Error ? e.message : String(e)}`)
  }
  if (res.ok) return res.json()
  await res.body?.cancel()
  const kind =
    res.status === 401 || res.status === 403 ? 'bad_key'
    : [402, 432, 433].includes(res.status) ? 'quota'
    : res.status === 429 || res.status >= 500 ? 'temporary' : 'refused'
  throw new OwnerSearchError(kind, `${who}: HTTP ${res.status}`)
}

const text = (v: unknown) => (typeof v === 'string' ? v : '')
const noTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
type Json = Record<string, unknown>
const rows = (v: unknown): Json[] => (Array.isArray(v) ? v.filter((x): x is Json => typeof x === 'object' && x !== null) : [])

/** Uses whichever key is in .env. Returns null when there is none: owner search is optional. */
export function searchProvider(env: NodeJS.ProcessEnv = process.env): SearchProvider | null {
  const tavily = env.TAVILY_API_KEY?.trim()
  if (tavily) {
    const base = env.TAVILY_URL ?? 'https://api.tavily.com'
    return {
      id: 'tavily',
      search: async (query, domains) => {
        const body = await getJson(
          `${base}/search`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tavily}` },
            body: JSON.stringify({ query, search_depth: 'basic', max_results: 15, ...(domains ? { include_domains: domains } : {}) }),
          },
          'Tavily',
        )
        return rows((body as Json)['results']).map((r) => ({ title: text(r['title']), url: text(r['url']), content: text(r['content']) }))
      },
    }
  }
  const brave = env.BRAVE_API_KEY?.trim()
  if (brave) {
    const base = env.BRAVE_URL ?? 'https://api.search.brave.com'
    return {
      id: 'brave',
      search: async (query, domains) => {
        const q = domains ? `${query} (${domains.map((d) => `site:${d}`).join(' OR ')})` : query
        const body = await getJson(
          `${base}/res/v1/web/search?${new URLSearchParams({ q, count: '20' })}`,
          { headers: { Accept: 'application/json', 'X-Subscription-Token': brave } },
          'Brave',
        )
        const web = (body as Json)['web'] as Json | undefined
        return rows(web?.['results']).map((r) => ({
          title: noTags(text(r['title'])), url: text(r['url']), content: noTags(text(r['description'])),
        }))
      },
    }
  }
  return null
}

const ROLE =
  '(?:co-?\\s?founder|founder|co-?\\s?owner|owner|proprietor|proprietress|c\\.?e\\.?o\\.?|chief executive officer|managing director|managing partner|executive director|creative director|medical director|general manager|marketing manager|head of marketing|president|principal|director)'
const ROLES = new RegExp(`(?<![\\p{L}])${ROLE}(?:\\s*(?:&|and|/|,|\\|)\\s*${ROLE})*(?![\\p{L}])`, 'iu')

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^(www|m|mobile|[a-z]{2})\./, '')
  } catch {
    return ''
  }
}
const isSite = (host: string, site: string) => host === site || host.endsWith(`.${site}`)

function mentions(biz: Business, raw: string): boolean {
  const name = fold(biz.name)
  if (name.length < 3) return false
  if (` ${fold(raw)} `.includes(` ${name} `)) return true
  const joined = name.replace(/ /g, '')
  return joined.length >= 6 && fold(raw).split(' ').includes(joined) // a handle, such as @adastyles
}

/** How sure we are that a result is about this business and not another one with the same name. */
function matchBonus(biz: Business, hit: Hit): number {
  const all = `${hit.title} ${hit.content} ${hit.url}`
  if (biz.domain && all.toLowerCase().includes(biz.domain.toLowerCase())) return 15
  const country = biz.countryCode ? new Intl.DisplayNames(['en'], { type: 'region' }).of(biz.countryCode) : null
  const places = [biz.city, country].filter((p): p is string => Boolean(p)).map(fold)
  const near = ` ${fold(all.replace(new RegExp(biz.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' '))} `
  return places.some((p) => p.length > 2 && near.includes(` ${p} `)) ? 12 : 0
}

/** Finds the parts of a text where the business and a job title stand together, and returns the title. */
function roleHere(biz: Business, raw: string): string | null {
  for (const part of raw.split(/(?:[.!?](?=\s))|[\n\u2022\u00b7;]|\s\.\.\.\s?/)) {
    if (!mentions(biz, part)) continue
    // Only the words next to the business count: "Owner at Bella Foods, buyer at Ada Styles" is not our owner
    const low = part.toLowerCase()
    const at = low.indexOf(biz.name.toLowerCase())
    const around = at >= 0 ? part.slice(Math.max(0, at - 60), at + biz.name.length + 40) : part.slice(0, 160)
    const m = ROLES.exec(around)
    if (!m) continue
    const between = at >= 0 ? around.slice(Math.min(m.index + m[0].length, around.length), Math.max(0, around.toLowerCase().indexOf(biz.name.toLowerCase()))) : ''
    if (/\b(?:at|of)\s+(?!the\b|$)\p{Lu}/u.test(between)) continue // "... at Bella Foods, ... Ada Styles"
    if (/\b(former|formerly|ex|previously|past|assistant|deputy|vice|late)\b/i.test(around.slice(0, m.index + m[0].length))) continue
    if (kindOf(m[0])) return m[0]
  }
  return null
}

const LABEL = new RegExp(`(?<![\\p{L}])(${ROLE}(?:\\s*(?:&|and|/)\\s*${ROLE})?)\\s*[:\\u2013-]\\s*`, 'iu')
const PROFILE_BASE = 68
const TEXT_BASE = 62

export function readHits(hits: Hit[], biz: Business): FoundPerson[] {
  const found: FoundPerson[] = []
  const single = fold(biz.name).split(' ').length === 1
  for (const hit of hits) {
    const host = hostOf(hit.url)
    const all = `${hit.title}. ${hit.content}`
    if (!host || !mentions(biz, all)) continue
    const extra = matchBonus(biz, hit) - (single ? 12 : 0)
    const push = (rawName: string, rawRole: string, base: number, context: string) => {
      const kind = kindOf(rawRole)
      const name = asPersonName(rawName, { business: biz.name })
      if (!kind || !name) return
      const role = /^c\.?e\.?o\.?$/i.test(rawRole) ? 'CEO' : rawRole.charAt(0).toUpperCase() + rawRole.slice(1).replace(/\bceo\b/gi, 'CEO')
      found.push({
        name, role, kind, source: 'search', pageUrl: hit.url, confidence: Math.max(20, Math.min(88, base + extra)),
        context: context.replace(/\s+/g, ' ').trim().slice(0, 300),
      })
    }

    // Somebody's own profile: "Ada Obi - Founder - Ada Styles | LinkedIn", "Ada Obi (@ada.obi) ..."
    const linkedin = isSite(host, 'linkedin.com') && /\/in\//.test(hit.url)
    const handle = /^(.{3,60}?)\s*\(@[\w.]+\)/u.exec(hit.title)?.[1]
    const profileName = linkedin ? hit.title.split(/\s+[-\u2013\u2014|]\s+/)[0] : handle
    if (profileName && asPersonName(profileName, { business: biz.name })) {
      const rest = hit.title.slice(profileName.length).replace(/\s*[|-]\s*LinkedIn.*$/i, '')
      const role = roleHere(biz, rest) ?? roleHere(biz, hit.content)
      if (role) push(profileName, role, PROFILE_BASE, `${hit.title}. ${hit.content}`)
      continue
    }

    // Anything else that says it in words: the business's own page, an interview, a news story
    for (const part of all.split(/[\n\u2022\u00b7|]|\s\.\.\.\s?/)) {
      for (const m of namedInText(part, biz.name)) push(m.name, m.role, m.old ? 30 : TEXT_BASE, m.context)
      // "Founder: Ada Obi". The name is matched separately, because capitals matter there and not in the title
      const label = LABEL.exec(part)
      const name = label ? /^(?:\p{Lu}(?:\.|[\p{L}'\u2019-]+)\s*){2,4}/u.exec(part.slice(label.index + label[0].length))?.[0] : undefined
      if (label && name && !/\b(former|ex|assistant|deputy|vice)\s*$/i.test(part.slice(0, label.index + 1))) push(name, label[1] ?? '', TEXT_BASE, part)
    }
  }

  // Two different sites saying the same thing is worth more than either alone
  const sites = new Map<string, Set<string>>()
  for (const p of found) {
    const key = normalizePersonName(p.name)
    sites.set(key, (sites.get(key) ?? new Set()).add(hostOf(p.pageUrl)))
  }
  return mergePeople(
    found.map((p) => ((sites.get(normalizePersonName(p.name))?.size ?? 0) > 1 ? { ...p, confidence: Math.min(92, p.confidence + 10) } : p)),
  )
}

export const socialQuery = (b: Business) => `"${b.name}" ${b.city ?? ''} founder owner CEO`.replace(/\s+/g, ' ')
export const webQuery = (b: Business) => `who is the founder or owner of "${b.name}" ${b.city ?? ''}`.trim()

/** UK Companies House: free, official, and only for businesses in the United Kingdom. */
export function ukRegister(env: NodeJS.ProcessEnv = process.env): ((b: Business) => Promise<FoundPerson[]>) | null {
  const key = env.COMPANIES_HOUSE_API_KEY?.trim()
  if (!key) return null
  const base = env.COMPANIES_HOUSE_URL ?? 'https://api.company-information.service.gov.uk'
  const headers = { Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}` }
  const plain = (n: string) => fold(n).replace(/\b(ltd|limited|llp|plc|uk|the|co|company)\b/g, ' ').replace(/\s+/g, ' ').trim()
  return async (b) => {
    const body = await getJson(`${base}/search/companies?${new URLSearchParams({ q: b.name, items_per_page: '20' })}`, { headers }, 'Companies House')
    const same = rows((body as Json)['items']).filter((c) => c['company_status'] === 'active' && plain(text(c['title'])) === plain(b.name))
    const post = (v: string | null | undefined) => (v ?? '').replace(/\s/g, '').toUpperCase()
    const here = b.postcode ? same.filter((c) => post(text((c['address'] as Json | undefined)?.['postal_code'])) === post(b.postcode)) : []
    const company = here[0] ?? (same.length === 1 ? same[0] : undefined) // several with one name and no address: do not guess
    if (!company) return []
    const no = text(company['company_number'])
    const list = await getJson(`${base}/company/${encodeURIComponent(no)}/officers?items_per_page=50`, { headers }, 'Companies House')
    return rows((list as Json)['items'])
      .filter((o) => !o['resigned_on'] && o['officer_role'] === 'director')
      .flatMap((o): FoundPerson[] => {
        const [last = '', first = ''] = text(o['name']).split(',').map((x) => x.trim()) // "OBI, Ada Mary"
        const cap = (w: string) => w.toLowerCase().replace(/(^|[-'\s])\p{L}/gu, (c) => c.toUpperCase())
        const name = asPersonName(`${first.split(/\s+/)[0] ?? ''} ${cap(last)}`)
        return name
          ? [{
              name, role: 'Director', kind: 'boss', source: 'register', confidence: here[0] ? 88 : 70,
              pageUrl: `https://find-and-update.company-information.service.gov.uk/company/${no}/officers`,
              context: `${text(company['title'])}, company ${no}. Active director: ${name}.`,
            }]
          : []
      })
      .slice(0, 6)
  }
}
