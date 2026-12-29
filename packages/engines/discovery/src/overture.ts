import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parquetMetadataAsync, parquetReadObjects, type AsyncBuffer, type FileMetaData, type RowGroup } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import { dataDir, sleep, userAgent, withCache } from './http'
import { insideArea, type BBox, type ResolvedArea } from './nominatim'
import { parseWebsite } from './normalize'
import { PRESETS, type PresetId } from './presets'
import { DiscoveryError, type DiscoveredBusiness, type Log } from './types'

/**
 * Overture Maps places: a free, monthly, worldwide list built mostly from Facebook business pages, plus
 * Microsoft, Foursquare and others. It is published as a few large Parquet files. Parquet keeps the smallest and
 * largest coordinates of each block in the file's footer, so we read the footers, pick the blocks that touch the
 * searched area, and download only those. Everything downloaded is kept on disk, so a second niche in the same
 * city costs little or nothing.
 */
const BASE = () => process.env.OVERTURE_URL ?? 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com'
const MAX_MB = () => Number(process.env.OVERTURE_MAX_MB ?? 150)
const DAY = 86_400_000
const FETCH_TIMEOUT_MS = 180_000
/** Overture's own 0-1 guess that the place exists. Low values are mostly abandoned pages. */
const MIN_CONFIDENCE = 0.4

const FIND_COLUMNS = ['bbox', 'taxonomy']
const DETAIL_COLUMNS = [
  'id', 'names', 'confidence', 'operating_status', 'websites', 'socials', 'emails', 'phones', 'addresses', 'sources',
]

type FileRef = { key: string; size: number }
type Release = { version: string; files: FileRef[] }

async function getText(url: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(url, { headers: { 'User-Agent': userAgent() }, signal: AbortSignal.timeout(30_000) })
  } catch (e) {
    throw new DiscoveryError('network', `Overture: ${e instanceof Error ? e.message : String(e)}`, { retryable: true })
  }
  if (!res.ok) throw new DiscoveryError('http', `Overture: HTTP ${res.status}`, { retryable: res.status >= 500 })
  return res.text()
}

const tagValues = (xml: string, tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, 'g'))].map((m) => m[1] ?? '')

async function latestRelease(): Promise<Release> {
  const { value } = await withCache(`overture-release:${BASE()}`, DAY, true, async () => {
    const list = await getText(`${BASE()}/?list-type=2&prefix=release/&delimiter=/`)
    const version = tagValues(list, 'Prefix')
      .map((p) => /^release\/(\d{4}-\d{2}-\d{2}\.\d+)\/$/.exec(p)?.[1])
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1)
    if (!version) throw new DiscoveryError('parse', 'Overture: no release found')
    const xml = await getText(`${BASE()}/?list-type=2&prefix=${encodeURIComponent(`release/${version}/theme=places/type=place/`)}`)
    const files = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)]
      .map((m) => ({ key: tagValues(m[1] ?? '', 'Key')[0] ?? '', size: Number(tagValues(m[1] ?? '', 'Size')[0] ?? 0) }))
      .filter((f) => f.key.endsWith('.parquet') && f.size > 0)
    if (files.length === 0) throw new DiscoveryError('parse', `Overture: release ${version} has no place files`)
    return { version, files }
  })
  return value
}

/** Reads parts of a remote file, keeping every part on disk. */
function remoteFile(release: string, f: FileRef, meter: { bytes: number }): AsyncBuffer {
  const dir = path.join(dataDir(), 'cache', 'overture', release)
  const id = createHash('sha256').update(f.key).digest('hex').slice(0, 12)
  return {
    byteLength: f.size,
    async slice(start: number, end = f.size): Promise<ArrayBuffer> {
      const local = path.join(dir, `${id}-${start}-${end}.bin`)
      if (existsSync(local)) {
        const b = await readFile(local)
        if (b.byteLength === end - start) return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
      }
      const buf = await fetchRange(`${BASE()}/${f.key}`, start, end)
      meter.bytes += buf.byteLength
      await mkdir(dir, { recursive: true })
      const tmp = `${local}.${process.pid}.tmp`
      await writeFile(tmp, new Uint8Array(buf))
      await rename(tmp, local) // so a stopped download never looks finished
      return buf
    },
  }
}

async function fetchRange(url: string, start: number, end: number): Promise<ArrayBuffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': userAgent(), Range: `bytes=${start}-${end - 1}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      })
      if (res.status !== 206) {
        await res.body?.cancel()
        throw new DiscoveryError('http', `Overture: HTTP ${res.status}`, { retryable: res.status >= 500 || res.status === 429 })
      }
      const buf = await res.arrayBuffer()
      if (buf.byteLength !== end - start) throw new Error('the download was cut short')
      return buf
    } catch (e) {
      const known = e instanceof DiscoveryError
      if (attempt >= 4 || (known && !e.retryable)) {
        if (known) throw e
        const timedOut = e instanceof Error && e.name === 'TimeoutError'
        throw new DiscoveryError(timedOut ? 'timeout' : 'network', `Overture: ${e instanceof Error ? e.message : String(e)}`, { retryable: true })
      }
      await sleep(2000 * 2 ** (attempt - 1))
    }
  }
}

/** Past releases are never read again. */
async function dropOldReleases(current: string): Promise<void> {
  const root = path.join(dataDir(), 'cache', 'overture')
  for (const name of await readdir(root).catch(() => [])) {
    if (name !== current) await rm(path.join(root, name), { recursive: true, force: true })
  }
}

const statsOf = (g: RowGroup, leaf: string) =>
  g.columns.find((c) => c.meta_data?.path_in_schema.join('.') === `bbox.${leaf}`)?.meta_data?.statistics

function touches(g: RowGroup, b: BBox): boolean {
  const n = (v: unknown, fallback: number) => (typeof v === 'number' ? v : fallback)
  const minX = n(statsOf(g, 'xmin')?.min_value, -180)
  const maxX = n(statsOf(g, 'xmax')?.max_value, 180)
  const minY = n(statsOf(g, 'ymin')?.min_value, -90)
  const maxY = n(statsOf(g, 'ymax')?.max_value, 90)
  return minX <= b.east && maxX >= b.west && minY <= b.north && maxY >= b.south
}

const columnBytes = (g: RowGroup, columns: string[]) =>
  g.columns.reduce(
    (n, c) => (columns.includes(c.meta_data?.path_in_schema[0] ?? '') ? n + Number(c.meta_data?.total_compressed_size ?? 0) : n),
    0,
  )

type FindRow = {
  bbox: { xmin: number; ymin: number } | null
  taxonomy: { primary?: string; hierarchy?: string[] | null; alternates?: string[] | null } | null
}
export type OvertureRow = {
  id: string
  names: { primary?: string } | null
  confidence: number | null
  operating_status: string | null
  websites: string[] | null
  socials: string[] | null
  emails: string[] | null
  phones: string[] | null
  addresses: { freeform?: string; locality?: string; postcode?: string; country?: string }[] | null
  sources: { dataset?: string }[] | null
}

const list = (v: string[] | null | undefined) => [...new Set((v ?? []).map((x) => x?.trim()).filter(Boolean))]

export function normalizePlace(
  row: OvertureRow, category: string, lon: number, lat: number, release: string,
): DiscoveredBusiness | undefined {
  const name = row.names?.primary?.trim()
  if (!name || row.operating_status === 'permanently_closed') return undefined
  if (row.confidence !== null && row.confidence < MIN_CONFIDENCE) return undefined

  const sites = list(row.websites).map(parseWebsite).filter((w) => w !== undefined)
  const website = sites.find((w) => !w.isSocial && !w.isAggregator) ?? sites[0]
  const socials = list([...list(row.socials), ...sites.filter((w) => w.isSocial).map((w) => w.url)]).filter(
    (u) => parseWebsite(u)?.isSocial,
  )
  const emails = list(row.emails).map((e) => e.toLowerCase()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
  const phones = list(row.phones)
  const a = row.addresses?.[0]
  const tag = (k: string, v: string | undefined) => (v ? { [k]: v } : {})

  return {
    provider: 'overture',
    externalId: row.id,
    sourceUrl: null, // the data has no web page per place
    name,
    ...(website ? { website } : {}),
    socials,
    emails,
    phones,
    address: {
      ...tag('street', a?.freeform), ...tag('city', a?.locality), ...tag('postcode', a?.postcode),
      ...tag('country', a?.country),
    },
    lat,
    lon,
    tags: {
      name, category, ...tag('website', website?.url), ...tag('email', emails.join(';')),
      ...tag('phone', phones.join(';')), ...tag('social', socials.join(';')), ...tag('address', a?.freeform),
    },
    extra: {
      confidence: row.confidence, release,
      datasets: [...new Set((row.sources ?? []).map((s) => s.dataset).filter(Boolean))],
    },
  }
}

export type OvertureResult = { businesses: DiscoveredBusiness[]; matched: number; downloadedMb: number; release: string }

export async function searchOverture(preset: PresetId, area: ResolvedArea, log: Log): Promise<OvertureResult> {
  const bbox = area.bbox
  if (!bbox) throw new DiscoveryError('area_not_found', 'Overture: the place has no boundary')
  const config = PRESETS[preset]
  const wanted = new Set<string>(config.overture)
  const onlineOnly = 'onlineOnly' in config && config.onlineOnly
  const release = await latestRelease()
  await dropOldReleases(release.version)
  const meter = { bytes: 0 }

  const blocks: { file: AsyncBuffer; metadata: FileMetaData; group: RowGroup; start: number }[] = []
  for (const f of release.files) {
    const file = remoteFile(release.version, f, meter)
    const metadata = await parquetMetadataAsync(file)
    let start = 0
    for (const group of metadata.row_groups) {
      if (touches(group, bbox)) blocks.push({ file, metadata, group, start })
      start += Number(group.num_rows)
    }
  }
  const mb = blocks.reduce((n, b) => n + columnBytes(b.group, [...FIND_COLUMNS, ...DETAIL_COLUMNS]), 0) / 1e6
  log(`Overture ${release.version}: ${blocks.length} block(s) cover the area, up to ${mb.toFixed(0)} MB`)
  if (mb > MAX_MB()) {
    throw new DiscoveryError('too_big', `Overture: this area needs about ${mb.toFixed(0)} MB, over the ${MAX_MB()} MB limit`)
  }

  const businesses: DiscoveredBusiness[] = []
  let matched = 0
  for (const { file, metadata, group, start } of blocks) {
    const range = { file, metadata, compressors, rowStart: start, rowEnd: start + Number(group.num_rows) }
    const found = (await parquetReadObjects({ ...range, columns: FIND_COLUMNS })) as FindRow[]
    const hits: { i: number; category: string; lon: number; lat: number }[] = []
    found.forEach(({ bbox: at, taxonomy: t }, i) => {
      if (!at || !t) return
      const all = [...(t.hierarchy ?? []), ...(t.alternates ?? [])]
      if (all.some((c) => wanted.has(c)) && insideArea(area, at.xmin, at.ymin)) {
        hits.push({ i, category: t.primary ?? '', lon: at.xmin, lat: at.ymin })
      }
    })
    if (hits.length === 0) continue // nothing here: skip the bigger download
    const rows = (await parquetReadObjects({ ...range, columns: DETAIL_COLUMNS })) as OvertureRow[]
    for (const h of hits) {
      matched++
      const b = normalizePlace(rows[h.i]!, h.category, h.lon, h.lat, release.version)
      if (b && (!onlineOnly || b.website || b.socials.length > 0)) businesses.push(b)
    }
  }
  log(`Overture: ${businesses.length} usable of ${matched} matched, ${(meter.bytes / 1e6).toFixed(1)} MB downloaded`)
  return { businesses, matched, downloadedMb: Math.round(meter.bytes / 1e5) / 10, release: release.version }
}
