import { and, desc, discoveryRuns, eq, inArray, sql, type Db, type LeadStatus } from '@meridian/db'
import type { DiscoverySummary } from './run'

export type RunRequest = {
  workspaceId: string
  preset: string
  countryCode?: string | undefined
  city?: string | undefined
  useCache: boolean
}

export async function createRun(db: Db, r: RunRequest): Promise<string> {
  const [row] = await db
    .insert(discoveryRuns)
    .values({
      workspaceId: r.workspaceId,
      preset: r.preset,
      countryCode: r.countryCode?.toUpperCase() ?? null,
      city: r.city ?? null,
      useCache: r.useCache,
    })
    .returning({ id: discoveryRuns.id })
  if (!row) throw new Error('discovery run insert returned no row')
  return row.id
}

export async function attachJob(db: Db, runId: string, jobId: string): Promise<void> {
  await db.update(discoveryRuns).set({ jobId }).where(eq(discoveryRuns.id, runId))
}

export async function markRunning(db: Db, runId: string, jobId: string): Promise<void> {
  await db
    .update(discoveryRuns)
    .set({
      status: 'running',
      jobId,
      attempts: sql`${discoveryRuns.attempts} + 1`,
      startedAt: new Date(),
      finishedAt: null,
      error: null,
    })
    .where(eq(discoveryRuns.id, runId))
}

export async function markCompleted(db: Db, runId: string, summary: DiscoverySummary): Promise<void> {
  await db
    .update(discoveryRuns)
    .set({ status: 'completed', summary, error: null, finishedAt: new Date() })
    .where(eq(discoveryRuns.id, runId))
}

export async function markFailed(db: Db, runId: string, error: string): Promise<void> {
  await db
    .update(discoveryRuns)
    .set({ status: 'failed', error: error.slice(0, 2000), finishedAt: new Date() })
    .where(eq(discoveryRuns.id, runId))
}

/** A temporary failure the queue will try again: still waiting, with the reason kept for the operator. */
export async function markRetrying(db: Db, runId: string, error: string): Promise<void> {
  await db
    .update(discoveryRuns)
    .set({ status: 'queued', error: error.slice(0, 2000), finishedAt: null })
    .where(eq(discoveryRuns.id, runId))
}

/** The same search already waiting or running, if any. */
export async function findActiveRun(db: Db, r: RunRequest): Promise<string | null> {
  const [row] = await db
    .select({ id: discoveryRuns.id })
    .from(discoveryRuns)
    .where(
      and(
        eq(discoveryRuns.workspaceId, r.workspaceId),
        eq(discoveryRuns.preset, r.preset),
        sql`${discoveryRuns.countryCode} is not distinct from ${r.countryCode?.toUpperCase() ?? null}`,
        sql`lower(${discoveryRuns.city}) is not distinct from ${r.city?.toLowerCase() ?? null}`,
        inArray(discoveryRuns.status, ['queued', 'running']),
        // A run left behind by a crashed worker must not block the same search forever
        sql`coalesce(${discoveryRuns.startedAt}, ${discoveryRuns.createdAt}) > now() - interval '30 minutes'`,
      ),
    )
    .limit(1)
  return row?.id ?? null
}

/**
 * Live counts for each search, worked out from the leads it found, so they move as the leads get analysed.
 * They stay at zero for searches made before leads were linked to their search.
 */
const AUDIT = `(select i.id from investigations i where i.business_id = rb.business_id and i.kind = 'website_audit' and i.status = 'completed' order by i.created_at desc limit 1)`
/** The lead got at least this far at some point, even if it was marked something else later. */
const reached = (...to: LeadStatus[]) =>
  `exists (select 1 from lead_events e where e.business_id = rb.business_id and e.to_status in (${to.map((x) => `'${x}'`).join(', ')}))`

const RUN_LEADS = sql.raw(`(
  select json_build_object(
    'total', count(*),
    'new', count(*) filter (where rb.is_new),
    'withWebsite', count(*) filter (where exists (select 1 from websites w where w.business_id = rb.business_id)),
    'reachable', count(*) filter (where exists (
      select 1 from contact_points c where c.business_id = rb.business_id and c.stale_at is null
        and (c.type = 'phone' or (c.type = 'email' and coalesce(c.role, 'unknown') not in ('privacy_legal', 'no_reply', 'technical'))))),
    'analysed', count(*) filter (where ${AUDIT} is not null),
    'contacted', count(*) filter (where ${reached('contacted', 'replied', 'meeting_booked', 'converted')}),
    'replied', count(*) filter (where ${reached('replied', 'meeting_booked', 'converted')}),
    'clients', count(*) filter (where ${reached('converted')}),
    'withProblems', count(*) filter (where exists (
      select 1 from findings f where f.investigation_id = ${AUDIT} and f.severity in ('high', 'critical')))
  )
  from discovery_run_businesses rb where rb.run_id = "discovery_runs"."id")`)

export type RunLeads = {
  total: number
  new: number
  withWebsite: number
  reachable: number
  analysed: number
  withProblems: number
  contacted: number
  replied: number
  clients: number
}

const RUN_COLUMNS = {
  id: discoveryRuns.id,
  jobId: discoveryRuns.jobId,
  provider: discoveryRuns.provider,
  preset: discoveryRuns.preset,
  countryCode: discoveryRuns.countryCode,
  city: discoveryRuns.city,
  status: discoveryRuns.status,
  attempts: discoveryRuns.attempts,
  summary: discoveryRuns.summary,
  error: discoveryRuns.error,
  startedAt: discoveryRuns.startedAt,
  finishedAt: discoveryRuns.finishedAt,
  createdAt: discoveryRuns.createdAt,
  leads: sql<RunLeads>`${RUN_LEADS}`,
}

export async function listRuns(db: Db, opts: { limit: number; offset: number }) {
  return db
    .select(RUN_COLUMNS)
    .from(discoveryRuns)
    .orderBy(desc(discoveryRuns.createdAt))
    .limit(opts.limit)
    .offset(opts.offset)
}

export async function countRuns(db: Db): Promise<number> {
  const [row] = await db.select({ total: sql<number>`count(*)::int` }).from(discoveryRuns)
  return row?.total ?? 0
}

export async function getRun(db: Db, id: string) {
  const [row] = await db.select(RUN_COLUMNS).from(discoveryRuns).where(eq(discoveryRuns.id, id)).limit(1)
  return row ?? null
}
