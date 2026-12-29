import { discoveryRunBusinesses, type Db } from '@meridian/db'
import { resolveArea } from './nominatim'
import { searchOverpass } from './overpass'
import { searchOverture } from './overture'
import { persistBusiness } from './persist'
import { PRESETS, type PresetId } from './presets'
import { DiscoveryError, type DiscoveredBusiness, type Log, type ProviderId } from './types'

export type DiscoveryRunParams = {
  runId: string
  workspaceId: string
  preset: PresetId
  countryCode?: string
  city?: string
  useCache: boolean
}

/** What one source contributed. "added" counts leads that no source had given us before. */
export type SourceResult = {
  id: ProviderId
  ok: boolean
  found: number
  added: number
  error?: string
  downloadedMb?: number
}

export type DiscoverySummary = {
  sources: SourceResult[]
  area: string
  preset: PresetId
  fromCache: boolean
  fetched: number
  usable: number
  created: number
  merged: number
  mergedBy: Record<string, number>
  unchanged: number
  ambiguous: number
  phonesRejected: number
  errors: number
  errorSamples: string[]
  osmDataTimestamp?: string
  durationMs: number
}

function describe(id: ProviderId, r: PromiseSettledResult<{ businesses: DiscoveredBusiness[] }>): SourceResult {
  if (r.status === 'fulfilled') return { id, ok: true, found: r.value.businesses.length, added: 0 }
  const e: unknown = r.reason
  const kind = e instanceof DiscoveryError ? e.kind : 'unexpected'
  return { id, ok: false, found: 0, added: 0, error: `[${kind}] ${e instanceof Error ? e.message : String(e)}` }
}

export async function runDiscoverySearch(
  db: Db, p: DiscoveryRunParams, log: Log,
): Promise<DiscoverySummary> {
  const started = Date.now()
  const preset = PRESETS[p.preset]
  const area = await resolveArea(p.city, p.countryCode, p.useCache, log)

  // Ask every source at once. One being down must not cost us what the others know.
  const [osm, overture] = await Promise.allSettled([
    searchOverpass(
      {
        preset: p.preset,
        useCache: p.useCache,
        area,
        ...(p.countryCode ? { countryCode: p.countryCode } : {}),
        ...(p.city ? { city: p.city } : {}),
      },
      log,
    ),
    searchOverture(p.preset, area, log),
  ])
  if (osm.status === 'rejected' && overture.status === 'rejected') {
    const temporary = (e: unknown) => !(e instanceof DiscoveryError) || e.retryable
    throw temporary(osm.reason) ? osm.reason : temporary(overture.reason) ? overture.reason : osm.reason
  }

  const sources: SourceResult[] = [
    describe('osm', osm),
    {
      ...describe('overture', overture),
      ...(overture.status === 'fulfilled' ? { downloadedMb: overture.value.downloadedMb } : {}),
    },
  ]
  const businesses: DiscoveredBusiness[] = [
    ...(osm.status === 'fulfilled' ? osm.value.businesses : []),
    ...(overture.status === 'fulfilled' ? overture.value.businesses : []),
  ]
  for (const x of sources) if (!x.ok) log(`source ${x.id} failed: ${x.error}`)

  const ctx = {
    workspaceId: p.workspaceId,
    industry: preset.industry,
    niche: preset.niche,
    countryCode: p.countryCode?.toUpperCase() ?? null,
    city: p.city ?? null,
  }

  const s: DiscoverySummary = {
    sources,
    area: area.displayName, preset: p.preset, fromCache: osm.status === 'fulfilled' && osm.value.stats.cached,
    fetched: businesses.length, usable: businesses.length,
    created: 0, merged: 0, mergedBy: {}, unchanged: 0, ambiguous: 0,
    phonesRejected: 0, errors: 0, errorSamples: [], durationMs: 0,
    ...(osm.status === 'fulfilled' && osm.value.stats.osmDataTimestamp
      ? { osmDataTimestamp: osm.value.stats.osmDataTimestamp }
      : {}),
  }

  let i = 0
  for (const b of businesses) {
    i++
    try {
      const o = await persistBusiness(db, ctx, b, p.preset)
      s.phonesRejected += o.phonesRejected
      if (o.businessIds.length > 0) {
        const isNew = o.kind === 'created' || o.kind === 'ambiguous_created'
        const source = sources.find((x) => x.id === b.provider)
        if (isNew && source) source.added++
        await db
          .insert(discoveryRunBusinesses)
          .values(o.businessIds.map((businessId) => ({ runId: p.runId, businessId, isNew })))
          .onConflictDoNothing()
      }
      if (o.kind === 'created') s.created++
      else if (o.kind === 'ambiguous_created') { s.created++; s.ambiguous++ }
      else if (o.kind === 'unchanged') s.unchanged++
      else {
        s.merged++
        const r = o.rule ?? 'unknown'
        s.mergedBy[r] = (s.mergedBy[r] ?? 0) + 1
      }
    } catch (err) {
      s.errors++
      if (s.errorSamples.length < 5) {
        s.errorSamples.push(`${b.externalId}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    if (i % 100 === 0) log(`saved ${i}/${businesses.length}`)
  }

  s.durationMs = Date.now() - started
  return s
}