import { randomBytes } from 'node:crypto'
import {
  and, businesses, businessReports, desc, eq, evidence, findings, investigations, reportSettings,
  websites, workspaces, type Db,
} from '@meridian/db'
import { buildBusinessReport, defaultIncluded, type WebsiteScores } from '@meridian/website'
import type { FastifyPluginAsync } from 'fastify'

async function ensureReportRow(db: Db, businessId: string) {
  const [row] = await db.select().from(businessReports).where(eq(businessReports.businessId, businessId)).limit(1)
  if (row) return row
  const [created] = await db
    .insert(businessReports)
    .values({ businessId, token: randomBytes(24).toString('base64url') })
    .onConflictDoNothing()
    .returning()
  if (created) return created
  const [again] = await db.select().from(businessReports).where(eq(businessReports.businessId, businessId)).limit(1)
  if (!again) throw new Error('business_reports row could not be created')
  return again
}

async function loadInput(db: Db, businessId: string, overrides: Record<string, boolean>, includeMobile: boolean) {
  const [business] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1)
  if (!business) return null

  const [site] = await db
    .select()
    .from(websites)
    .where(eq(websites.businessId, businessId))
    .orderBy(desc(websites.isPrimary))
    .limit(1)

  const [audit] = site
    ? await db
        .select()
        .from(investigations)
        .where(and(eq(investigations.websiteId, site.id), eq(investigations.kind, 'website_audit'), eq(investigations.status, 'completed')))
        .orderBy(desc(investigations.createdAt))
        .limit(1)
    : []

  const [mobile] = site
    ? await db
        .select()
        .from(investigations)
        .where(and(eq(investigations.websiteId, site.id), eq(investigations.kind, 'browser_audit'), eq(investigations.status, 'completed')))
        .orderBy(desc(investigations.createdAt))
        .limit(1)
    : []

  const auditFindings = audit
    ? await db
        .select({
          id: findings.id, code: findings.code, title: findings.title, severity: findings.severity,
          isObjective: findings.isObjective, affectedUrl: findings.affectedUrl,
          evidenceKind: evidence.kind, evidenceSourceUrl: evidence.sourceUrl, evidenceStoragePath: evidence.storagePath,
        })
        .from(findings)
        .innerJoin(evidence, eq(evidence.id, findings.evidenceId))
        .where(eq(findings.investigationId, audit.id))
    : []

  const [ws] = await db.select({ id: workspaces.id }).from(workspaces).limit(1)
  const [settings] = ws ? await db.select().from(reportSettings).where(eq(reportSettings.workspaceId, ws.id)).limit(1) : []

  const isParked = audit?.summary?.['outcome'] === 'placeholder'
  const placeholder = audit?.summary?.['placeholder'] as { detail: string } | undefined

  return {
    business: { name: business.name, city: business.city, niche: business.niche },
    website: site ? { domain: site.domain } : null,
    isParked,
    parkedDetail: placeholder?.detail ?? null,
    scores: (audit?.summary?.['scores'] as WebsiteScores | undefined) ?? null,
    mobileScores: (mobile?.summary?.['scores'] as WebsiteScores | undefined) ?? null,
    includeMobile,
    findings: auditFindings.map((f) => ({
      id: f.id, code: f.code, title: f.title, severity: f.severity, isObjective: f.isObjective,
      affectedUrl: f.affectedUrl,
      evidence: { sourceUrl: f.evidenceSourceUrl, kind: f.evidenceKind, storagePath: f.evidenceStoragePath },
    })),
    overrides,
    brand: settings
      ? {
          orgName: settings.orgName, contactLine: settings.contactLine, logoPath: settings.logoPath,
          brandMode: settings.brandMode, showMeridianCredit: settings.showMeridianCredit,
        }
      : null,
  }
}

export const businessReportRoutes =
  (db: Db): FastifyPluginAsync =>
  async (app) => {
    // Internal: selection + preview + the share link, for the logged-in operator.
    app.get('/api/v1/businesses/:id/business-report', async (req, reply) => {
      const { id } = req.params as { id: string }
      const row = await ensureReportRow(db, id)
      const input = await loadInput(db, id, row.findingOverrides, row.includeMobile)
      if (!input) return reply.code(404).send({ error: 'Business not found' })

      return {
        data: {
          report: buildBusinessReport(input),
          token: row.token,
          includeMobile: row.includeMobile,
          // Only the latest audit, the same findings the report is built from
          selectable: input.findings.map((f) => ({
            id: f.id, code: f.code,
            included: row.findingOverrides[f.code] ?? defaultIncluded(f),
            isOverridden: f.code in row.findingOverrides,
          })),
        },
      }
    })

    app.put('/api/v1/businesses/:id/business-report/findings', async (req, reply) => {
      const { id } = req.params as { id: string }
      const body = req.body as { findingId?: unknown; include?: unknown }
      if (typeof body.findingId !== 'string' || typeof body.include !== 'boolean') {
        return reply.code(400).send({ error: 'findingId and include are required' })
      }
      const [finding] = await db
        .select({ code: findings.code })
        .from(findings)
        .innerJoin(investigations, eq(investigations.id, findings.investigationId))
        .where(and(eq(findings.id, body.findingId), eq(investigations.businessId, id)))
        .limit(1)
      if (!finding) return reply.code(404).send({ error: 'Finding not found for this business' })

      const row = await ensureReportRow(db, id)
      // Stored by code, not id: every audit creates new ids, so an id would be forgotten after a re-audit
      const next = { ...row.findingOverrides, [finding.code]: body.include }
      const [updated] = await db
        .update(businessReports)
        .set({ findingOverrides: next, updatedAt: new Date() })
        .where(eq(businessReports.businessId, id))
        .returning()
      return { data: updated }
    })

    app.put('/api/v1/businesses/:id/business-report/mobile', async (req, reply) => {
      const { id } = req.params as { id: string }
      const body = req.body as { includeMobile?: unknown }
      if (typeof body.includeMobile !== 'boolean') return reply.code(400).send({ error: 'includeMobile is required' })
      const row = await ensureReportRow(db, id)
      const [updated] = await db
        .update(businessReports)
        .set({ includeMobile: body.includeMobile, updatedAt: new Date() })
        .where(eq(businessReports.businessId, id))
        .returning()
      return { data: updated }
    })

    // Public: the actual shareable link. No auth — the token IS the access control.
    app.get('/api/v1/report/:token', async (req, reply) => {
      const { token } = req.params as { token: string }
      const [row] = await db.select().from(businessReports).where(eq(businessReports.token, token)).limit(1)
      if (!row) return reply.code(404).send({ error: 'Report not found' })
      const input = await loadInput(db, row.businessId, row.findingOverrides, row.includeMobile)
      if (!input) return reply.code(404).send({ error: 'Report not found' })
      return { data: buildBusinessReport(input) }
    })
  }