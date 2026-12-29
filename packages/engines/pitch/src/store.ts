import { greeting, peopleOf } from '@meridian/contacts'
import {
  and, asc, businesses, contactPoints, desc, eq, findings, inArray, investigations, leadEvents, pitches, pitchSettings, sql,
  suppressions, websites, type Db, type PitchKind, type PitchStyle,
} from '@meridian/db'
import { catalogueFor } from '@meridian/website'
import { checkPitch, type Check } from './check'
import { compose, friendlyName, NO_WEBSITE, NOT_WORKING, STYLES, type Brief, type Problem, type Situation } from './compose'

const WAIT_DAYS = 7
const BAD_MAILBOX = new Set(['privacy_legal', 'no_reply', 'technical'])
const REPLIED = ['replied', 'meeting_booked', 'converted'] as const

export type Recipient = { via: 'email' | 'phone' | 'instagram' | 'facebook' | 'social'; value: string; label: string }
export type NotReady = 'not_checked' | 'could_not_check' | 'nothing_to_say' | null

function socialOf(url: string): { via: Recipient['via']; label: string } {
  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^(www|m)\./, '')
    } catch {
      return ''
    }
  })()
  if (host.endsWith('instagram.com')) return { via: 'instagram', label: 'Instagram' }
  if (/(^|\.)(facebook|fb)\.com$/.test(host)) return { via: 'facebook', label: 'Facebook' }
  const names: Record<string, string> = { 'linkedin.com': 'LinkedIn', 'x.com': 'X', 'twitter.com': 'X', 'tiktok.com': 'TikTok', 'youtube.com': 'YouTube' }
  return { via: 'social', label: Object.entries(names).find(([h]) => host.endsWith(h))?.[1] ?? 'social' }
}

export async function signatureOf(db: Db, workspaceId: string): Promise<string> {
  const [row] = await db.select({ s: pitchSettings.signature }).from(pitchSettings).where(eq(pitchSettings.workspaceId, workspaceId)).limit(1)
  return row?.s ?? ''
}

export async function saveSignature(db: Db, workspaceId: string, signature: string): Promise<void> {
  const old = (await signatureOf(db, workspaceId)).trim()
  const next = signature.trim()
  await db.transaction(async (tx) => {
    await tx
      .insert(pitchSettings)
      .values({ workspaceId, signature: next })
      .onConflictDoUpdate({ target: pitchSettings.workspaceId, set: { signature: next, updatedAt: new Date() } })
    // Drafts already written get the new name too, as long as they still end with the old one
    const drafts = await tx
      .select({ id: pitches.id, body: pitches.body, kind: pitches.kind })
      .from(pitches)
      .where(and(eq(pitches.workspaceId, workspaceId), eq(pitches.status, 'draft')))
    for (const d of drafts) {
      const body = d.body.trimEnd()
      const start = old ? (body.endsWith(old) ? body.slice(0, -old.length).trimEnd() : null) : d.kind === 'message' || body.endsWith('Best,') ? body : null
      if (start === null) continue
      const joined = next ? `${start}${d.kind === 'email' ? '\n' : '\n\n'}${next}` : start
      await tx.update(pitches).set({ body: joined }).where(eq(pitches.id, d.id))
    }
  })
}

type Loaded = {
  lead: { id: string; workspaceId: string; name: string; status: string }
  brief: Brief
  notReady: NotReady
  recipients: Recipient[]
  suppressed: boolean
  auditAgeDays: number | null
}

export async function loadPitchContext(db: Db, businessId: string): Promise<Loaded | null> {
  const [b] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1)
  if (!b) return null
  const [[site], contacts, people, signature, [searched], blocked] = await Promise.all([
    db.select().from(websites).where(eq(websites.businessId, b.id)).orderBy(desc(websites.isPrimary), asc(websites.createdAt)).limit(1),
    db
      .select()
      .from(contactPoints)
      .where(and(eq(contactPoints.businessId, b.id), sql`${contactPoints.staleAt} is null`))
      .orderBy(desc(contactPoints.confidence)),
    peopleOf(db, b.id),
    signatureOf(db, b.workspaceId),
    db
      .execute(sql`
        select exists (select 1 from business_sources bs join source_records s on s.id = bs.source_record_id
          where bs.business_id = ${b.id} and s.provider <> 'manual') as yes`)
      .then((r) => r.rows as { yes: boolean }[]),
    db.select({ type: suppressions.type, value: suppressions.value }).from(suppressions).where(eq(suppressions.workspaceId, b.workspaceId)),
  ])

  const isBlocked = (type: string, v: string) => blocked.some((s) => s.type === type && s.value.toLowerCase() === v.toLowerCase())
  const domainBlocked = (d: string) => blocked.some((s) => s.type === 'domain' && (d === s.value.toLowerCase() || d.endsWith(`.${s.value.toLowerCase()}`)))
  const suppressed = site ? domainBlocked(site.domain.toLowerCase()) : false

  const owner = people.find((p) => p.sure) ?? null
  const ORDER = ['general', 'sales', 'booking', 'support', 'named_person', 'unknown']
  const emails = contacts
    .filter((c) => c.type === 'email' && !BAD_MAILBOX.has(c.role ?? '') && !isBlocked('email', c.normalizedValue) && !domainBlocked(c.normalizedValue.split('@')[1] ?? ''))
    .sort(
      (x, y) =>
        Number(y.normalizedValue === owner?.email) - Number(x.normalizedValue === owner?.email) ||
        ORDER.indexOf(x.role ?? 'unknown') - ORDER.indexOf(y.role ?? 'unknown'),
    )
  const recipients: Recipient[] = [
    ...emails.map((c): Recipient => ({ via: 'email', value: c.normalizedValue, label: c.normalizedValue === owner?.email ? `${c.value} (${owner.name})` : c.value })),
    ...contacts.filter((c) => c.type === 'phone' && !isBlocked('phone', c.normalizedValue)).map((c): Recipient => ({ via: 'phone', value: c.normalizedValue, label: c.value })),
    ...contacts.filter((c) => c.type === 'social').map((c): Recipient => ({ ...socialOf(c.value), value: c.value })),
  ]

  let situation: Situation = { type: 'website', problems: [] }
  let notReady: NotReady = null
  let auditAgeDays: number | null = null
  if (!site) {
    const social = recipients.find((r) => r.via === 'instagram' || r.via === 'facebook')
    situation = { type: 'no_website', foundOn: social?.label ?? null }
  } else {
    const latest = async (kind: 'website_audit' | 'browser_audit') =>
      (
        await db
          .select()
          .from(investigations)
          .where(and(eq(investigations.websiteId, site.id), eq(investigations.kind, kind), eq(investigations.status, 'completed')))
          .orderBy(desc(investigations.createdAt))
          .limit(1)
      )[0]
    const [audit, mobile] = await Promise.all([latest('website_audit'), latest('browser_audit')])
    const outcome = audit?.summary?.['outcome']
    if (!audit) notReady = 'not_checked'
    else if (outcome === 'placeholder' || outcome === 'dead') situation = { type: 'not_working', domain: site.domain }
    else if (outcome !== 'ok' && outcome !== 'tls_error') notReady = 'could_not_check'
    else {
      // An older phone check may describe a website that has since changed
      const ids = [audit.id, ...(mobile && mobile.summary?.['outcome'] === 'ok' && mobile.createdAt.getTime() > audit.createdAt.getTime() - 30 * 86_400_000 ? [mobile.id] : [])]
      const problems: Problem[] = await db
        .select({ code: findings.code, severity: findings.severity, isObjective: findings.isObjective, confidence: findings.confidence })
        .from(findings)
        .where(inArray(findings.investigationId, ids))
      situation = { type: 'website', problems }
      if (!problems.some((p) => p.isObjective && p.confidence >= 60 && catalogueFor(p.code)?.pitchLine)) notReady = 'nothing_to_say'
    }
    if (audit) auditAgeDays = Math.floor((Date.now() - audit.createdAt.getTime()) / 86_400_000)
  }

  const country = b.countryCode ? (new Intl.DisplayNames(['en'], { type: 'region' }).of(b.countryCode) ?? null) : null
  return {
    lead: { id: b.id, workspaceId: b.workspaceId, name: b.name, status: b.status },
    brief: {
      businessId: b.id, businessName: b.name, niche: b.niche, place: b.city ?? country, cameFromSearch: Boolean(searched?.yes),
      greeting: greeting(owner, friendlyName(b.name)), signature, situation,
    },
    notReady, recipients, suppressed, auditAgeDays,
  }
}

const openDraft = async (db: Db, businessId: string) =>
  (await db.select().from(pitches).where(and(eq(pitches.businessId, businessId), eq(pitches.status, 'draft'))).limit(1))[0] ?? null

export async function getPitch(db: Db, businessId: string) {
  const ctx = await loadPitchContext(db, businessId)
  if (!ctx) return null
  const [draft, sent] = await Promise.all([
    openDraft(db, businessId),
    db.select().from(pitches).where(and(eq(pitches.businessId, businessId), eq(pitches.status, 'sent'))).orderBy(desc(pitches.sentAt)).limit(20),
  ])
  return {
    draft, sent, notReady: ctx.notReady, recipients: ctx.recipients, signature: ctx.brief.signature,
    checks: draft ? runChecks(ctx, draft, sent.length) : [],
    facts: (draft?.problems ?? []).map((code) => ({
      code,
      text: code === NO_WEBSITE ? 'We know of no website for them' : code === NOT_WORKING ? 'Their web address shows no working website' : (catalogueFor(code)?.observed ?? code),
    })),
  }
}

/** Is every problem in the message still true, going by the latest check? */
function outdated(ctx: Loaded, problems: string[]): boolean {
  const s = ctx.brief.situation
  if (ctx.notReady === 'not_checked') return true // they turned out to have a website we have not looked at
  if (ctx.notReady === 'could_not_check') return false // nothing newer to go by, and the age warning covers it
  if (s.type === 'website') return problems.some((c) => !s.problems.some((p) => p.code === c))
  return !problems.includes(s.type === 'no_website' ? NO_WEBSITE : NOT_WORKING)
}

function runChecks(ctx: Loaded, d: { kind: PitchKind; subject: string; body: string; problems: string[] }, sentBefore: number): Check[] {
  return checkPitch({
    kind: d.kind, subject: d.subject, body: d.body, problems: d.problems, greeting: ctx.brief.greeting, signature: ctx.brief.signature,
    leadStatus: ctx.lead.status, suppressed: ctx.suppressed, canReach: ctx.recipients.length > 0,
    auditAgeDays: d.problems.includes(NO_WEBSITE) ? null : ctx.auditAgeDays, noWebsite: d.problems.includes(NO_WEBSITE), outdated: outdated(ctx, d.problems), sentBefore,
  })
}

/** Writes a draft, or another version of the one that is there. Returns why not, when there is nothing honest to write. */
export async function writePitch(
  db: Db, businessId: string, want: { kind?: PitchKind | undefined; style?: PitchStyle | undefined } = {}, lessons?: PitchLessons,
): Promise<'missing' | 'blocked' | Exclude<NotReady, null> | 'ok'> {
  const ctx = await loadPitchContext(db, businessId)
  if (!ctx) return 'missing'
  if (ctx.notReady) return ctx.notReady
  if (ctx.suppressed || ctx.lead.status === 'do_not_contact') return 'blocked'
  const learnt = lessons ?? (await pitchLessons(db))
  const old = await openDraft(db, businessId)
  const kind = want.kind ?? old?.kind ?? (ctx.recipients.some((r) => r.via === 'email') || ctx.recipients.length === 0 ? 'email' : 'message')
  const style = want.style ?? old?.style ?? bestStyle(learnt, businessId)
  const same = old !== null && old.kind === kind && old.style === style
  const variant = same ? old.variant + 1 : 0
  const learned = Object.fromEntries(learnt.problems.map((p) => [p.code, p.factor]))
  const p = compose({ ...ctx.brief, learned }, kind, style, variant)
  if (!p) return 'nothing_to_say'
  const values = { kind, style, variant, ...p, edited: false, updatedAt: new Date() }
  await db
    .insert(pitches)
    .values({ ...values, workspaceId: ctx.lead.workspaceId, businessId })
    .onConflictDoUpdate({ target: pitches.businessId, targetWhere: sql`status = 'draft'`, set: values })
  return 'ok'
}

export async function editPitch(db: Db, businessId: string, v: { subject: string; body: string }): Promise<boolean> {
  const rows = await db
    .update(pitches)
    .set({ ...v, edited: true, updatedAt: new Date() })
    .where(and(eq(pitches.businessId, businessId), eq(pitches.status, 'draft')))
    .returning({ id: pitches.id })
  return rows.length > 0
}

export async function dropDraft(db: Db, businessId: string): Promise<void> {
  await db.delete(pitches).where(and(eq(pitches.businessId, businessId), eq(pitches.status, 'draft')))
}

/** The operator says they sent it. Meridian never sends anything itself. */
export async function markSent(db: Db, businessId: string, v: { via: string; to: string }): Promise<{ error: string } | 'ok' | 'missing'> {
  const ctx = await loadPitchContext(db, businessId)
  const draft = await openDraft(db, businessId)
  if (!ctx || !draft) return 'missing'
  const stop = runChecks(ctx, draft, 0).find((c) => c.level === 'stop')
  if (stop) return { error: stop.text }
  return db.transaction(async (tx) => {
    const now = new Date()
    const [done] = await tx
      .update(pitches)
      .set({ status: 'sent', sentVia: v.via, sentTo: v.to, sentAt: now, updatedAt: now })
      .where(and(eq(pitches.id, draft.id), eq(pitches.status, 'draft')))
      .returning({ id: pitches.id })
    if (!done) return 'missing' as const // two clicks at once
    const first = ctx.lead.status === 'discovered' || ctx.lead.status === 'unresponsive'
    if (first) await tx.update(businesses).set({ status: 'contacted', updatedAt: now }).where(eq(businesses.id, businessId))
    await tx.insert(leadEvents).values({
      workspaceId: ctx.lead.workspaceId, businessId, fromStatus: first ? (ctx.lead.status as 'discovered') : null,
      toStatus: first ? 'contacted' : null, note: `Sent by ${v.via} to ${v.to}.${draft.subject ? ` Subject: ${draft.subject}` : ''}`,
    })
    return 'ok' as const
  })
}

/** Drafts for the leads that are ready and worth it. Leaves alone anyone already contacted or already drafted. */
export async function writeMany(db: Db, f: { limit: number; runId?: string | undefined }): Promise<{ written: number; skipped: number }> {
  const id = sql`${businesses.id}`
  const audit = sql`(select i.id from investigations i where i.business_id = ${id} and i.kind = 'website_audit' and i.status = 'completed' order by i.created_at desc limit 1)`
  const rows = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(
      and(
        eq(businesses.status, 'discovered'),
        f.runId ? sql`exists (select 1 from discovery_run_businesses rb where rb.business_id = ${id} and rb.run_id = ${f.runId})` : undefined,
        sql`not exists (select 1 from pitches p where p.business_id = ${id})`,
        sql`exists (select 1 from contact_points c where c.business_id = ${id} and c.stale_at is null
          and (c.type = 'phone' or (c.type = 'email' and coalesce(c.role, 'unknown') not in ('privacy_legal', 'no_reply', 'technical'))))`,
        // Only leads whose website was checked. A missing website needs a person to look first, so those are done one by one
        sql`(select i.summary->>'outcome' from investigations i where i.id = ${audit}) in ('ok', 'tls_error')`,
      ),
    )
    .orderBy(
      sql`(select coalesce(sum(case f.severity when 'critical' then 8 when 'high' then 5 when 'medium' then 3 else 0 end), 0) from findings f where f.investigation_id = ${audit}) desc`,
      businesses.name,
    )
    .limit(f.limit)
  const lessons = await pitchLessons(db)
  let written = 0
  for (const r of rows) if ((await writePitch(db, r.id, {}, lessons)) === 'ok') written++
  return { written, skipped: rows.length - written }
}

export async function listPitches(db: Db, f: { status: 'draft' | 'sent'; limit: number; offset: number }) {
  const where = and(eq(pitches.status, f.status), f.status === 'draft' ? sql`${businesses.status} <> 'do_not_contact'` : undefined)
  const [rows, [t]] = await Promise.all([
    db
      .select({
        id: pitches.id, businessId: pitches.businessId, business: businesses.name, leadStatus: businesses.status, kind: pitches.kind,
        style: pitches.style, subject: pitches.subject, body: pitches.body, edited: pitches.edited, sentVia: pitches.sentVia,
        sentTo: pitches.sentTo, sentAt: pitches.sentAt, updatedAt: pitches.updatedAt,
      })
      .from(pitches)
      .innerJoin(businesses, eq(businesses.id, pitches.businessId))
      .where(where)
      .orderBy(f.status === 'sent' ? desc(pitches.sentAt) : asc(pitches.createdAt))
      .limit(f.limit)
      .offset(f.offset),
    db.select({ n: sql<number>`count(*)::int` }).from(pitches).innerJoin(businesses, eq(businesses.id, pitches.businessId)).where(where),
  ])
  return { rows, total: t?.n ?? 0 }
}

// ---------- learning ----------
export type Lesson = { key: string; sent: number; waiting: number; replied: number }
export type PitchLessons = {
  sent: number
  problems: (Lesson & { code: string; text: string; factor: number })[]
  styles: (Lesson & { factor: number })[]
}
const PRIOR = 10

/** How much better or worse than usual something does. 1 until there is real evidence either way. */
export function factorOf(l: { sent: number; waiting: number; replied: number }, average: number): number {
  const n = Math.max(0, l.sent - l.waiting)
  return (l.replied + PRIOR * average) / (n + PRIOR) / average
}

export async function pitchLessons(db: Db): Promise<PitchLessons> {
  const rows = await db
    .select({
      style: pitches.style, problems: pitches.problems,
      // Written out in full: in a one-table select Drizzle drops the table name, and business_id would then mean e.business_id
      replied: sql<boolean>`exists (select 1 from lead_events e where e.business_id = pitches.business_id
        and e.to_status in (${sql.join(REPLIED.map((r) => sql`${r}`), sql`, `)}) and e.created_at >= pitches.sent_at)`,
      fresh: sql<boolean>`${pitches.sentAt} > now() - make_interval(days => ${WAIT_DAYS})`,
    })
    .from(pitches)
    .where(eq(pitches.status, 'sent'))
  const tally = (keysOf: (r: (typeof rows)[number]) => string[]) => {
    const m = new Map<string, Lesson>()
    for (const r of rows) {
      for (const key of keysOf(r)) {
        const l = m.get(key) ?? { key, sent: 0, waiting: 0, replied: 0 }
        l.sent++
        if (r.replied) l.replied++
        else if (r.fresh) l.waiting++
        m.set(key, l)
      }
    }
    return [...m.values()]
  }
  const judged = rows.filter((r) => r.replied || !r.fresh)
  const average = (judged.filter((r) => r.replied).length + 0.08 * PRIOR) / (judged.length + PRIOR)
  const byFactor = <T extends { factor: number; sent: number }>(a: T, b: T) => b.factor - a.factor || b.sent - a.sent
  return {
    sent: rows.length,
    problems: tally((r) => r.problems)
      .map((l) => ({
        ...l, code: l.key, factor: factorOf(l, average),
        text: l.key === NO_WEBSITE ? 'They have no website.' : l.key === NOT_WORKING ? 'Their website does not open.' : (catalogueFor(l.key)?.observed ?? l.key),
      }))
      .sort(byFactor),
    styles: tally((r) => [r.style]).map((l) => ({ ...l, factor: factorOf(l, average) })).sort(byFactor),
  }
}

/** Mostly the style that gets replies, but one lead in four tries another, or we would never know. */
export function bestStyle(l: PitchLessons, businessId: string): PitchStyle {
  let h = 0
  for (const c of businessId) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const rotate = STYLES[h % STYLES.length]!
  const top = l.styles[0]
  if (!top || top.sent - top.waiting < 10 || top.factor <= 1 || h % 4 === 0) return rotate
  return top.key as PitchStyle
}
