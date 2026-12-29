import { MinGap, fetchJson, withCache } from './http'
import { DiscoveryError, type Log } from './types'

const gate = new MinGap(1100) // policy: max 1 request/second
const DAY = 86_400_000

type NominatimHit = {
  osm_type: string
  osm_id: number
  display_name: string
  category?: string
  type?: string
  boundingbox?: [string, string, string, string] // south, north, west, east
  geojson?: { type: string; coordinates: unknown }
}

type Ring = [number, number][]
export type BBox = { south: number; north: number; west: number; east: number }
export type ResolvedArea = {
  overpassAreaId: number
  displayName: string
  bbox: BBox | null
  /** Outlines and holes together. Empty when the service sent no outline. */
  rings: Ring[]
}

function ringsOf(g: NominatimHit['geojson']): Ring[] {
  if (g?.type === 'Polygon') return g.coordinates as Ring[]
  if (g?.type === 'MultiPolygon') return (g.coordinates as Ring[][]).flat()
  return []
}

/** True when the point is inside the area. Falls back to the box when there is no outline. */
export function insideArea(area: Pick<ResolvedArea, 'bbox' | 'rings'>, lon: number, lat: number): boolean {
  const b = area.bbox
  if (!b || lat < b.south || lat > b.north || lon < b.west || lon > b.east) return false
  if (area.rings.length === 0) return true
  let inside = false
  for (const ring of area.rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!
      const [xj, yj] = ring[j]!
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

/** Picks the best hit that has a boundary: a boundary relation, else any relation, else a way. */
function pickArea(hits: NominatimHit[]): NominatimHit | undefined {
  return (
    hits.find((h) => h.osm_type === 'relation' && h.category === 'boundary') ??
    hits.find((h) => h.osm_type === 'relation') ??
    hits.find((h) => h.osm_type === 'way')
  )
}

/** Finds a city, state or region, or the whole country when no city is given. */
export async function resolveArea(
  city: string | undefined,
  countryCode: string | undefined,
  useCache: boolean,
  log: Log,
): Promise<ResolvedArea> {
  const base = process.env.NOMINATIM_URL ?? 'https://nominatim.openstreetmap.org'
  const country = countryCode ? new Intl.DisplayNames(['en'], { type: 'region' }).of(countryCode.toUpperCase()) : undefined
  const place = city ?? country
  if (!place) throw new DiscoveryError('bad_input', 'Provide a country code, a city, or both')
  const params = new URLSearchParams({
    q: place, format: 'jsonv2', limit: '10', polygon_geojson: '1', polygon_threshold: city ? '0.002' : '0.02',
  })
  if (!city) params.set('featureType', 'country')
  if (countryCode) params.set('countrycodes', countryCode.toLowerCase())
  const url = `${base}/search?${params}`

  const { value: hits } = await withCache(`nominatim:${url}`, 30 * DAY, useCache, async () => {
    await gate.wait()
    return fetchJson<NominatimHit[]>(url, {}, { timeoutMs: 20_000, attempts: 3, label: 'Nominatim', log })
  })

  if (hits.length === 0) {
    throw new DiscoveryError('area_not_found', `Nominatim found nothing for "${place}"`)
  }
  const hit = pickArea(hits)
  if (!hit) {
    throw new DiscoveryError(
      'area_not_found',
      `"${place}" only matched points, not areas (first match: ${hits[0]?.display_name})`,
    )
  }
  // Overpass area ids are offsets of OSM ids: relation +3600000000, way +2400000000
  const overpassAreaId = (hit.osm_type === 'relation' ? 3_600_000_000 : 2_400_000_000) + hit.osm_id
  log(`Nominatim: "${place}" -> ${hit.osm_type}/${hit.osm_id} (${hit.display_name})`)
  const [south, north, west, east] = (hit.boundingbox ?? []).map(Number)
  const bbox =
    south !== undefined && north !== undefined && west !== undefined && east !== undefined
      ? { south, north, west, east }
      : null
  return { overpassAreaId, displayName: hit.display_name, bbox, rings: ringsOf(hit.geojson) }
}