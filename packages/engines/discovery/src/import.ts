import { createHash } from 'node:crypto'
import { discoveryRunBusinesses, discoveryRuns, type Db } from '@meridian/db'
import { parseWebsite } from './normalize'
import { persistBusiness } from './persist'
import { PRESETS, type PresetId } from './presets'
import type { DiscoveredBusiness } from './types'

/** The preset name stored on runs that came from pasted addresses rather than a search. */
export const IMPORT_PRESET = 'import'

export type ImportResult = { runId: string | null; added: number; known: number; rejected: { line: string; reason: string }[] }

const titleCase = (s: string) =>
  s.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/(^| )\p{L}/gu, (c) => c.toUpperCase())

/** One pasted line: an address, optionally followed by a comma or tab and the business name. */
export function parseImportLine(line: string): DiscoveredBusiness | { reason: string } {
  const [rawUrl = '', ...rest] = line.split(/[,\t]/)
  const handle = /^@([\w.]{2,30})$/.exec(rawUrl.trim())?.[1]
  const site = parseWebsite(handle ? `https://www.instagram.com/${handle}` : rawUrl)
  if (!site || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(site.domain)) return { reason: 'Not a web address' }
  if (site.isAggregator) return { reason: 'A shared site, not the business\'s own page' }

  const parts = new URL(site.url).pathname.split('/').filter(Boolean)
  const profile = parts.filter((p) => !['pages', 'company', 'in', 'channel', 'c', 'people', 'p'].includes(p))[0]
  if (site.isSocial && !profile) return { reason: 'Add the page name after the address' }

  // Facebook's old address form carries the page in the query, everything else is tracking noise
  const u = new URL(site.url)
  const pageId = site.isSocial ? u.searchParams.get('id') : null
  const url = site.isSocial ? `https://${site.domain}${u.pathname.replace(/\/+$/, '')}${pageId ? `?id=${pageId}` : ''}` : site.url
  const name =
    rest.join(',').trim().slice(0, 200) ||
    titleCase(site.isSocial ? decodeURIComponent(profile ?? '').replace(/^@/, '') : (site.domain.split('.')[0] ?? site.domain))

  return {
    provider: 'manual',
    externalId: createHash('sha256').update(site.isSocial ? url.toLowerCase() : site.domain).digest('hex').slice(0, 24),
    sourceUrl: url,
    name,
    website: { ...site, url },
    socials: [], emails: [], phones: [], address: {},
    tags: { name, website: url },
  }
}

export async function importLeads(
  db: Db,
  p: { workspaceId: string; lines: string[]; countryCode?: string | undefined; preset?: PresetId | undefined },
): Promise<ImportResult> {
  const good: DiscoveredBusiness[] = []
  const rejected: ImportResult['rejected'] = []
  for (const line of p.lines) {
    const r = parseImportLine(line)
    if ('reason' in r) rejected.push({ line, reason: r.reason })
    else good.push(r)
  }
  if (good.length === 0) return { runId: null, added: 0, known: 0, rejected }

  const countryCode = p.countryCode?.toUpperCase() ?? null
  const type = p.preset ? PRESETS[p.preset] : null
  return db.transaction(async (tx) => {
    const now = new Date()
    const [run] = await tx
      .insert(discoveryRuns)
      .values({
        workspaceId: p.workspaceId, provider: 'manual', preset: IMPORT_PRESET, countryCode,
        status: 'completed', startedAt: now, finishedAt: now,
      })
      .returning({ id: discoveryRuns.id })
    if (!run) throw new Error('import run insert returned no row')

    let added = 0
    const ctx = { workspaceId: p.workspaceId, industry: type?.industry ?? null, niche: type?.niche ?? null, countryCode, city: null }
    const seen = new Set<string>()
    for (const b of good) {
      const o = await persistBusiness(tx as unknown as Db, ctx, b, IMPORT_PRESET)
      const isNew = o.kind === 'created' || o.kind === 'ambiguous_created'
      if (isNew) added++
      for (const businessId of o.businessIds) {
        seen.add(businessId)
        await tx.insert(discoveryRunBusinesses).values({ runId: run.id, businessId, isNew }).onConflictDoNothing()
      }
    }
    return { runId: run.id, added, known: seen.size - added, rejected }
  })
}
