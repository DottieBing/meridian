import { discoveryRuns, sql, type Db } from '@meridian/db'
import { PRESETS, type PresetId } from './presets'

/**
 * How Meridian learns, without any AI service. It counts what happened to the leads of each niche and place, and
 * estimates how the next ones will do. Method "learning/1":
 *
 *  - reach     share of leads with a phone or a usable email
 *  - problems  share of checked websites with a serious problem, i.e. something real to write about
 *  - outcome   replies per contacted lead, plus 3 for every client, since clients are the point
 *
 *  score = reach x problems x outcome
 *
 * Small numbers lie: 1 reply from 1 email is not a 100% niche. So every rate is mixed with the average of all
 * leads, as if we had already seen PRIOR leads behaving averagely, and outcomes are marked down while they are still
 * uncertain. The more real results, the less either matters.
 */
export const LEARNING_METHOD = 'learning/1'
const PRIOR = 10
/** Someone contacted a few days ago has not said no. They only count once they had a fair chance to answer. */
export const WAIT_DAYS = 7
const CLIENT_WEIGHT = 3

export type Tally = {
  found: number
  reachable: number
  checked: number
  withProblems: number
  contacted: number
  waiting: number
  replied: number
  clients: number
}
export type Trust = 'none' | 'early' | 'fair' | 'good'
export type Ranked = Tally & {
  key: string
  score: number
  /** 0-100, for showing: the best group is 100. */
  relative: number
  trust: Trust
}

const EMPTY: Tally = { found: 0, reachable: 0, checked: 0, withProblems: 0, contacted: 0, waiting: 0, replied: 0, clients: 0 }
const add = (a: Tally, b: Tally): Tally => ({
  found: a.found + b.found, reachable: a.reachable + b.reachable, checked: a.checked + b.checked,
  withProblems: a.withProblems + b.withProblems, contacted: a.contacted + b.contacted, waiting: a.waiting + b.waiting,
  replied: a.replied + b.replied, clients: a.clients + b.clients,
})
const judged = (t: Tally) => Math.max(0, t.contacted - t.waiting)
const blend = (hits: number, n: number, average: number) => (hits + PRIOR * average) / (n + PRIOR)

/** The blended rate, marked down by how unsure it still is. */
function cautious(hits: number, n: number, average: number): number {
  const mean = blend(hits, n, average)
  const spread = Math.sqrt((mean * (1 - mean)) / (n + PRIOR + 1))
  return (mean * mean) / (mean + spread)
}

export function averages(all: Tally) {
  // Until there is data these are deliberately modest guesses. They only set the scale, not the order.
  return {
    reach: blend(all.reachable, all.found, 0.5),
    problems: blend(all.withProblems, all.checked, 0.5),
    reply: blend(all.replied, judged(all), 0.08),
    client: blend(all.clients, judged(all), 0.01),
  }
}

export const trustOf = (t: Tally): Trust => {
  const n = judged(t)
  return n === 0 ? 'none' : n < 10 ? 'early' : n < 30 ? 'fair' : 'good'
}

function potential(t: Tally, avg: ReturnType<typeof averages>): number {
  return blend(t.reachable, t.found, avg.reach) * blend(t.withProblems, t.checked, avg.problems)
}

export function scoreOf(t: Tally, avg: ReturnType<typeof averages>): number {
  const n = judged(t)
  return potential(t, avg) * (cautious(t.replied, n, avg.reply) + CLIENT_WEIGHT * cautious(t.clients, n, avg.client))
}

export function rank(groups: Map<string, Tally>, avg: ReturnType<typeof averages>): Ranked[] {
  const rows = [...groups].map(([key, t]) => ({ key, ...t, score: scoreOf(t, avg), trust: trustOf(t) }))
  const top = Math.max(...rows.map((r) => r.score), Number.EPSILON)
  return rows
    .map((r) => ({ ...r, relative: Math.round((100 * r.score) / top) }))
    .sort((a, b) => b.score - a.score || b.found - a.found)
}

/** Same numbers all day, new ones tomorrow, so suggestions do not jump about while you look at them. */
export function seeded(seed: string): () => number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gamma(shape: number, rnd: () => number): number {
  if (shape < 1) return gamma(shape + 1, rnd) * Math.max(rnd(), 1e-12) ** (1 / shape)
  const d = shape - 1 / 3
  const c = 1 / Math.sqrt(9 * d)
  for (;;) {
    const x = Math.sqrt(-2 * Math.log(Math.max(rnd(), 1e-12))) * Math.cos(2 * Math.PI * rnd())
    const v = (1 + c * x) ** 3
    if (v > 0 && Math.log(Math.max(rnd(), 1e-12)) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v
  }
}

/** A believable value for a rate, given what was seen. Wide when little was seen, tight when a lot was. */
function draw(hits: number, n: number, average: number, rnd: () => number): number {
  const a = gamma(hits + PRIOR * average, rnd)
  const b = gamma(Math.max(0, n - hits) + PRIOR * (1 - average), rnd)
  return a / (a + b)
}

export type Place = { countryCode: string; city: string | null }
export type Suggestion = {
  preset: PresetId
  place: Place
  why: 'proven' | 'promising' | 'new'
  niche: Tally
}

const placeKey = (p: Place) => `${p.countryCode}/${(p.city ?? '').toLowerCase()}`

/**
 * What to search next. All but one suggestion use what has worked best so far. The last one is always a niche we
 * know little about, drawn at random but weighted by how good it could plausibly be (Thompson sampling), because a
 * system that only repeats its winners never finds a better one.
 */
export function suggest(input: {
  niches: Map<string, Tally>
  places: Map<string, Tally>
  known: Place[]
  done: Set<string>
  avg: ReturnType<typeof averages>
  seed: string
  count: number
}): Suggestion[] {
  const { avg } = input
  const rnd = seeded(input.seed)
  const drawValue = (t: Tally) => {
    const n = judged(t)
    return (
      draw(t.reachable, t.found, avg.reach, rnd) * draw(t.withProblems, t.checked, avg.problems, rnd) *
      (draw(t.replied, n, avg.reply, rnd) + CLIENT_WEIGHT * draw(t.clients, n, avg.client, rnd))
    )
  }
  // Whole countries are often too big for one search, so they are only offered when no city there is known
  const known = input.known.filter(
    (p) => p.city !== null || !input.known.some((o) => o.city !== null && o.countryCode === p.countryCode),
  )
  const placeScore = new Map(known.map((p) => [placeKey(p), scoreOf(input.places.get(placeKey(p)) ?? EMPTY, avg)]))

  const options = (Object.keys(PRESETS) as PresetId[]).flatMap((preset) => {
    const place = known
      .filter((p) => !input.done.has(`${preset}@${placeKey(p)}`))
      .sort((x, y) => (placeScore.get(placeKey(y)) ?? 0) - (placeScore.get(placeKey(x)) ?? 0))[0]
    if (!place) return [] // already searched everywhere we know
    const niche = input.niches.get(nicheKey(PRESETS[preset])) ?? EMPTY
    const why: Suggestion['why'] = judged(niche) >= 10 && niche.replied > 0 && niche.replied / judged(niche) >= avg.reply ? 'proven' : niche.found > 0 ? 'promising' : 'new'
    return [{ preset, place, niche, why, best: scoreOf(niche, avg), drawn: drawValue(niche) }]
  })
  const strip = ({ preset, place, niche, why }: (typeof options)[number]): Suggestion => ({ preset, place, niche, why })

  const best = options
    .filter((o) => o.niche.found > 0)
    .sort((a, b) => b.best - a.best)
    .slice(0, input.count - 1)
  const explore = options
    .filter((o) => !best.includes(o))
    .sort((a, b) => Number(a.why === 'proven') - Number(b.why === 'proven') || b.drawn - a.drawn)
    .slice(0, input.count - best.length)
  return [...best, ...explore].map(strip)
}

export const nicheKey = (b: { industry: string | null; niche: string | null }) => `${b.industry ?? ''}/${b.niche ?? ''}`

type Row = Tally & { industry: string | null; niche: string | null; country_code: string | null; city: string | null }

export async function learn(db: Db, today: string) {
  const res = await db.execute(sql`
    with audit as (
      select distinct on (business_id) id, business_id from investigations
      where kind = 'website_audit' and status = 'completed'
      order by business_id, created_at desc),
    bad as (select distinct a.business_id from audit a join findings f on f.investigation_id = a.id and f.severity in ('high', 'critical')),
    reach as (
      select distinct business_id from contact_points
      where stale_at is null and (type = 'phone'
        or (type = 'email' and coalesce(role, 'unknown') not in ('privacy_legal', 'no_reply', 'technical')))),
    ev as (
      select business_id, min(created_at) as first_at,
        bool_or(to_status in ('replied', 'meeting_booked', 'converted')) as replied,
        bool_or(to_status = 'converted') as client
      from lead_events where to_status in ('contacted', 'replied', 'meeting_booked', 'converted')
      group by business_id)
    select b.industry, b.niche, b.country_code, b.city,
      count(*)::int as found,
      count(reach.business_id)::int as reachable,
      count(audit.id)::int as checked,
      count(bad.business_id)::int as "withProblems",
      count(ev.business_id)::int as contacted,
      (count(*) filter (where ev.first_at > now() - make_interval(days => ${WAIT_DAYS}) and not ev.replied and b.status = 'contacted'))::int as waiting,
      (count(*) filter (where ev.replied))::int as replied,
      (count(*) filter (where ev.client))::int as clients
    from businesses b
    left join audit on audit.business_id = b.id
    left join bad on bad.business_id = b.id
    left join reach on reach.business_id = b.id
    left join ev on ev.business_id = b.id
    group by 1, 2, 3, 4`)

  const niches = new Map<string, Tally>()
  const places = new Map<string, Tally>()
  const countries = new Map<string, Tally>()
  let all = EMPTY
  const bump = (m: Map<string, Tally>, k: string, r: Tally) => m.set(k, add(m.get(k) ?? EMPTY, r))
  for (const r of res.rows as unknown as Row[]) {
    all = add(all, r)
    if (r.industry) bump(niches, nicheKey(r), r)
    if (r.country_code) {
      bump(countries, r.country_code, r)
      bump(places, placeKey({ countryCode: r.country_code, city: r.city }), r)
    }
  }

  const runs = await db
    .selectDistinct({ preset: discoveryRuns.preset, countryCode: discoveryRuns.countryCode, city: discoveryRuns.city })
    .from(discoveryRuns)
    .where(sql`${discoveryRuns.status} <> 'failed' and ${discoveryRuns.countryCode} is not null and ${discoveryRuns.provider} <> 'manual'`)
  const known = new Map<string, Place>()
  const done = new Set<string>()
  for (const r of runs) {
    const p = { countryCode: r.countryCode!, city: r.city }
    if (!known.has(placeKey(p))) known.set(placeKey(p), p)
    done.add(`${r.preset}@${placeKey(p)}`)
  }

  const avg = averages(all)
  const ranked = rank(niches, avg)
  const suggestions = suggest({ niches, places, known: [...known.values()], done, avg, seed: today, count: 3 })
  // The best niche may have run out of places to search. Say so, or it would silently vanish from the list.
  const top = ranked[0] && ranked[0].replied > 0 && judged(ranked[0]) >= 10 ? ranked[0] : undefined
  const topPreset = (Object.keys(PRESETS) as PresetId[]).find((id) => nicheKey(PRESETS[id]) === top?.key)
  return {
    method: LEARNING_METHOD,
    waitDays: WAIT_DAYS,
    total: all,
    niches: ranked,
    countries: rank(countries, avg),
    suggestions,
    needsNewCity: topPreset && !suggestions.some((x) => x.preset === topPreset) ? topPreset : null,
  }
}
