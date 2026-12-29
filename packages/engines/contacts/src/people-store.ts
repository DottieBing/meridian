import { readSnapshot } from '@meridian/crawl'
import {
  and, businesses, businessPeople, contactPoints, desc, eq, evidence, pageSnapshots, sql, websites, type Db, type PersonKind, type SQL,
} from '@meridian/db'
import { SURE, extractPeople, mergePeople, normalizePersonName, type FoundPerson } from './people'

type Page = { url: string; html: string; hash: string }

export async function savePeople(
  db: Db,
  ctx: { workspaceId: string; businessId: string; businessName: string },
  pages: Page[],
): Promise<number> {
  const hashes = new Map(pages.map((p) => [p.url, p.hash]))
  const people = mergePeople(pages.flatMap((p) => extractPeople(p.html, p.url, ctx.businessName)))
  await db.transaction(async (tx) => {
    const now = new Date()
    for (const p of people) await upsertPerson(tx as unknown as Db, ctx, p, hashes.get(p.pageUrl) ?? null, now)
    // No longer on the website: flagged, not deleted. Anything the operator confirmed or added is left alone.
    await tx.execute(sql`
      update business_people bp set stale_at = ${now.toISOString()}::timestamptz
      from evidence e
      where bp.evidence_id = e.id and e.method like 'people:%' and bp.business_id = ${ctx.businessId}
        and bp.normalized_name <> all(${sql.param(people.map((p) => normalizePersonName(p.name)))}::text[]) and bp.review = 'unreviewed' and bp.stale_at is null`)
  })
  return people.length
}

export async function upsertPerson(
  db: Db, ctx: { workspaceId: string; businessId: string }, p: FoundPerson, hash: string | null, now: Date,
): Promise<void> {
  const [ev] = await db
    .insert(evidence)
    .values({
      workspaceId: ctx.workspaceId, sourceUrl: p.pageUrl,
      kind: p.source === 'register' ? 'registry_entry' : p.source === 'search' ? 'directory_listing' : 'page_snapshot',
      method: p.source === 'register' || p.source === 'search' ? `owner-search:${p.source}` : `people:${p.source}`,
      excerpt: p.context, contentHash: hash,
    })
    .returning({ id: evidence.id })
  if (!ev) throw new Error('evidence insert returned no row')
  await db
    .insert(businessPeople)
    .values({
      workspaceId: ctx.workspaceId, businessId: ctx.businessId, name: p.name, normalizedName: normalizePersonName(p.name), role: p.role, kind: p.kind,
      confidence: p.confidence, evidenceId: ev.id, lastSeenAt: now,
    })
    .onConflictDoUpdate({
      target: [businessPeople.businessId, businessPeople.normalizedName],
      set: { role: p.role, kind: p.kind, confidence: p.confidence, evidenceId: ev.id, lastSeenAt: now, staleAt: null },
      // Keep the better proof: a vague new mention must not replace a clear earlier one
      setWhere: sql`${businessPeople.review} = 'unreviewed' and (excluded.confidence >= ${businessPeople.confidence} or ${businessPeople.staleAt} is not null)`,
    })
}

export async function addPerson(
  db: Db,
  p: { businessId: string; name: string; role: string; kind: PersonKind; sourceUrl: string | null },
): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [biz] = await tx
      .select({ workspaceId: businesses.workspaceId })
      .from(businesses)
      .where(eq(businesses.id, p.businessId))
      .limit(1)
    if (!biz) return null
    const [ev] = await tx
      .insert(evidence)
      .values({
        workspaceId: biz.workspaceId, kind: 'directory_listing', sourceUrl: p.sourceUrl, method: 'added-by-hand',
        excerpt: `${p.name}, ${p.role}`,
      })
      .returning({ id: evidence.id })
    if (!ev) throw new Error('evidence insert returned no row')
    const values = {
      name: p.name, role: p.role, kind: p.kind, confidence: 100, review: 'confirmed' as const, evidenceId: ev.id,
      lastSeenAt: new Date(), staleAt: null,
    }
    const [row] = await tx
      .insert(businessPeople)
      .values({ ...values, workspaceId: biz.workspaceId, businessId: p.businessId, normalizedName: normalizePersonName(p.name) })
      .onConflictDoUpdate({ target: [businessPeople.businessId, businessPeople.normalizedName], set: values })
      .returning({ id: businessPeople.id })
    return row?.id ?? null
  })
}

/** Looks for owners in pages that earlier scans already saved. Uses no internet. */
export async function findPeopleInStoredPages(db: Db, log: (m: string) => void): Promise<{ sites: number; withPeople: number }> {
  const sites = await db
    .select({ id: websites.id, workspaceId: websites.workspaceId, businessId: businesses.id, businessName: businesses.name })
    .from(websites)
    .innerJoin(businesses, eq(businesses.id, websites.businessId))
    .where(and(eq(websites.isPrimary, true), sql`exists (select 1 from page_snapshots s where s.website_id = ${websites.id})`))
  let withPeople = 0
  for (const [i, site] of sites.entries()) {
    const rows = await db
      .selectDistinctOn([pageSnapshots.finalUrl], {
        url: pageSnapshots.finalUrl, hash: pageSnapshots.contentHash, path: pageSnapshots.storagePath, status: pageSnapshots.status,
      })
      .from(pageSnapshots)
      .where(eq(pageSnapshots.websiteId, site.id))
      .orderBy(pageSnapshots.finalUrl, desc(pageSnapshots.fetchedAt))
    const pages: Page[] = []
    for (const r of rows) {
      if (r.status < 200 || r.status >= 300) continue
      const html = await readSnapshot(r.path).catch(() => null) // the file may have been cleaned up
      if (html) pages.push({ url: r.url, hash: r.hash, html })
    }
    if (pages.length > 0 && (await savePeople(db, site, pages)) > 0) withPeople++
    if ((i + 1) % 50 === 0) log(`${i + 1}/${sites.length} websites read`)
  }
  return { sites: sites.length, withPeople }
}

/** SQL for "we know a name that is safe to use", the one rule every screen and job shares. */
export const hasSureOwner = (businessId: SQL) => sql`exists (
  select 1 from business_people p where p.business_id = ${businessId}
    and (p.review = 'confirmed' or (p.review = 'unreviewed' and p.stale_at is null and p.confidence >= ${SURE})))`

const RANK: Record<PersonKind, number> = { owner: 3, boss: 2, manager: 1 }

/** A published address whose name part contains the person's first or last name. Never guessed. */
function emailOf(name: string, emails: string[]): string | null {
  const words = normalizePersonName(name).split(' ').filter((w) => w.length > 2)
  return emails.find((e) => (e.split('@')[0] ?? '').split(/[._-]/).some((part) => words.includes(part))) ?? null
}

/** Everyone known for a business, the best person to write to first. */
export async function peopleOf(db: Db, businessId: string) {
  const [rows, emails] = await Promise.all([
    db
      .select({
        id: businessPeople.id, name: businessPeople.name, role: businessPeople.role, kind: businessPeople.kind,
        confidence: businessPeople.confidence, review: businessPeople.review, staleAt: businessPeople.staleAt,
        evidence: {
          method: evidence.method, sourceUrl: evidence.sourceUrl, excerpt: evidence.excerpt, capturedAt: evidence.capturedAt,
        },
      })
      .from(businessPeople)
      .innerJoin(evidence, eq(evidence.id, businessPeople.evidenceId))
      .where(eq(businessPeople.businessId, businessId)),
    db
      .select({ value: contactPoints.normalizedValue })
      .from(contactPoints)
      .where(and(eq(contactPoints.businessId, businessId), eq(contactPoints.type, 'email'), sql`${contactPoints.staleAt} is null`)),
  ])
  return rows
    .map((r) => ({
      ...r,
      sure: r.review === 'confirmed' || (r.review === 'unreviewed' && !r.staleAt && r.confidence >= SURE),
      email: emailOf(r.name, emails.map((e) => e.value)),
    }))
    .sort(
      (a, b) =>
        Number(a.review === 'rejected') - Number(b.review === 'rejected') ||
        Number(b.sure) - Number(a.sure) || RANK[b.kind] - RANK[a.kind] ||
        Number(b.review === 'confirmed') - Number(a.review === 'confirmed') || b.confidence - a.confidence,
    )
}
