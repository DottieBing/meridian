import {
  and, businessLocations, businesses, eq, inArray, investigations, sql, websites, type Db,
} from '@meridian/db'
import { OwnerSearchError, readHits, searchProvider, socialQuery, SOCIAL_SITES, ukRegister, webQuery, type Business } from './owner-search'
import { hasSureOwner, upsertPerson } from './people-store'
import { SURE, mergePeople, type FoundPerson } from './people'
import type { Log } from './types'

export const OWNER_SEARCH_METHOD = 'owner-search/1'
const AGAIN_AFTER_DAYS = 90

/** Stays inside the free allowance of 1,000 a month unless the operator raises it. */
export const monthlyLimit = (): number => Math.max(0, Number(process.env.OWNER_SEARCH_MONTHLY ?? 950) || 0)

export async function searchesThisMonth(db: Db): Promise<number> {
  const res = await db.execute(sql`
    select coalesce(sum((summary->>'searches')::int), 0)::int as n from investigations
    where kind = 'owner_search' and created_at >= date_trunc('month', now())`)
  return Number((res.rows[0] as { n?: number } | undefined)?.n ?? 0)
}

/** Reserves a search for a lead. Returns null when one is already waiting or running. */
export async function createOwnerSearch(db: Db, businessId: string): Promise<{ id: string } | null | 'missing'> {
  const [biz] = await db.select({ workspaceId: businesses.workspaceId }).from(businesses).where(eq(businesses.id, businessId)).limit(1)
  if (!biz) return 'missing'
  const [active] = await db
    .select({ id: investigations.id })
    .from(investigations)
    .where(
      and(
        eq(investigations.businessId, businessId), eq(investigations.kind, 'owner_search'),
        inArray(investigations.status, ['queued', 'running']), sql`${investigations.createdAt} > now() - interval '1 day'`,
      ),
    )
    .limit(1)
  if (active) return null
  const [row] = await db
    .insert(investigations)
    .values({ workspaceId: biz.workspaceId, businessId, kind: 'owner_search', methodVersion: OWNER_SEARCH_METHOD })
    .returning({ id: investigations.id })
  if (!row) throw new Error('investigation insert returned no row')
  return row
}

/** Leads worth searching: nobody known yet, not searched lately, and not ruled out. Easiest to contact first. */
export async function leadsNeedingOwner(
  db: Db, f: { limit: number; runId?: string | undefined; businessId?: string | undefined },
): Promise<string[]> {
  const id = sql`${businesses.id}`
  const rows = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(
      and(
        f.businessId ? eq(businesses.id, f.businessId) : undefined,
        f.runId ? sql`exists (select 1 from discovery_run_businesses rb where rb.business_id = ${id} and rb.run_id = ${f.runId})` : undefined,
        sql`${businesses.status} not in ('do_not_contact', 'not_suitable')`,
        sql`not ${hasSureOwner(id)}`,
        sql`not exists (
          select 1 from investigations i where i.business_id = ${id} and i.kind = 'owner_search'
            and (i.status in ('queued', 'running')
              or (i.status = 'completed' and i.summary->>'outcome' in ('found', 'maybe', 'nothing') and i.created_at > now() - make_interval(days => ${AGAIN_AFTER_DAYS}))))`,
      ),
    )
    .orderBy(
      sql`(select count(distinct c.type) from contact_points c where c.business_id = ${id} and c.stale_at is null and c.type in ('email', 'phone')) desc`,
      businesses.name,
    )
    .limit(f.limit)
  return rows.map((r) => r.id)
}

export type OwnerSearchSummary = {
  outcome: 'found' | 'maybe' | 'nothing' | 'limit' | 'not_set_up' | 'bad_key' | 'quota'
  searches: number
  places: ('social' | 'web' | 'uk_register')[]
  people: number
  error?: string
}

export async function runOwnerSearch(db: Db, id: string, log: Log): Promise<OwnerSearchSummary> {
  const [inv] = await db.select().from(investigations).where(eq(investigations.id, id)).limit(1)
  if (!inv || inv.kind !== 'owner_search') throw new Error(`Owner search ${id} not found`)
  if (inv.status === 'completed') return inv.summary as OwnerSearchSummary
  const [row] = await db
    .select({ name: businesses.name, city: businesses.city, countryCode: businesses.countryCode })
    .from(businesses)
    .where(eq(businesses.id, inv.businessId))
    .limit(1)
  if (!row) throw new Error('Business no longer exists')
  const [site] = await db
    .select({ domain: websites.domain })
    .from(websites)
    .where(and(eq(websites.businessId, inv.businessId), eq(websites.isPrimary, true)))
    .limit(1)
  const [place] = await db
    .select({ postcode: businessLocations.postalCode })
    .from(businessLocations)
    .where(and(eq(businessLocations.businessId, inv.businessId), sql`${businessLocations.postalCode} is not null`))
    .limit(1)
  const biz: Business = { ...row, domain: site?.domain ?? null, postcode: place?.postcode ?? null }
  await db.update(investigations).set({ status: 'running', startedAt: new Date(), error: null }).where(eq(investigations.id, id))

  // A retry carries on counting from what the first try already spent
  const s: OwnerSearchSummary = {
    outcome: 'nothing', searches: Number((inv.summary as { searches?: number } | null)?.searches ?? 0), places: [], people: 0,
  }
  const spend = async () => {
    s.searches++
    await db.update(investigations).set({ summary: s }).where(eq(investigations.id, id))
  }
  const found: FoundPerson[] = []
  const sure = () => found.some((p) => p.confidence >= SURE)
  const provider = searchProvider()
  const register = biz.countryCode === 'GB' ? ukRegister() : null
  let stopped: OwnerSearchSummary['outcome'] | null = null

  try {
    if (register) {
      found.push(...(await register(biz)))
      s.places.push('uk_register')
    }
    if (!provider) {
      if (!register) stopped = 'not_set_up'
    } else {
      let left = monthlyLimit() - (await searchesThisMonth(db))
      for (const step of ['social', 'web'] as const) {
        if (step === 'web' && sure()) break // the second search is only for leads the first one did not settle
        if (left <= 0) {
          stopped = 'limit'
          break
        }
        left--
        await spend()
        const hits = step === 'social' ? await provider.search(socialQuery(biz), SOCIAL_SITES) : await provider.search(webQuery(biz))
        found.push(...readHits(hits, biz))
        s.places.push(step)
      }
    }
  } catch (e) {
    if (!(e instanceof OwnerSearchError) || (e.kind !== 'bad_key' && e.kind !== 'quota')) throw e
    stopped = e.kind
    s.error = e.message
  }

  const people = mergePeople(found)
  await db.transaction(async (tx) => {
    const now = new Date()
    for (const p of people) await upsertPerson(tx as unknown as Db, inv, p, null, now)
  })
  s.people = people.length
  s.outcome = sure() ? 'found' : (stopped ?? (people.length > 0 ? 'maybe' : 'nothing'))
  await db.update(investigations).set({ status: 'completed', summary: s, finishedAt: new Date() }).where(eq(investigations.id, id))
  log(`owner search for ${biz.name}: ${s.outcome}, ${people.length} name(s), ${s.searches} search(es)`)
  return s
}
