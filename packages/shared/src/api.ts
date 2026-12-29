import { z } from 'zod'

const flag = z.enum(['true', 'false']).transform((v) => v === 'true')

const paging = {
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
}

export const pagingQuery = z.object(paging)

export const uuidParam = z.object({ id: z.string().uuid() })

/** The stages the operator sets by hand. "discovered" puts a lead back to the start. */
export const LEAD_STAGES = [
  'discovered', 'contacted', 'replied', 'meeting_booked', 'converted', 'unresponsive', 'not_suitable', 'do_not_contact',
] as const

export const leadUpdateRequest = z
  .object({
    status: z.enum(LEAD_STAGES).optional(),
    note: z.string().trim().min(1).max(2000).optional(),
  })
  .refine((v) => v.status !== undefined || v.note !== undefined, { message: 'Provide a status, a note, or both' })

export const addPersonRequest = z.object({
  name: z.string().trim().min(2).max(120),
  role: z.string().trim().min(2).max(80),
  sourceUrl: z.string().trim().url().max(600).regex(/^https?:\/\//i).optional(),
})
export const writePitchRequest = z.object({
  kind: z.enum(['email', 'message']).optional(),
  style: z.enum(['friendly', 'observational', 'direct', 'consultative']).optional(),
})
export const editPitchRequest = z.object({ subject: z.string().max(200), body: z.string().max(5000) })
export const pitchSentRequest = z.object({ via: z.string().trim().min(1).max(40), to: z.string().trim().min(1).max(600) })
export const pitchSettingsRequest = z.object({ signature: z.string().max(300) })
export const bulkPitchRequest = z.object({ limit: z.number().int().min(1).max(100).default(25), runId: z.string().uuid().optional() })
export const pitchListQuery = z.object({ status: z.enum(['draft', 'sent']).default('draft'), ...paging })

export const bulkOwnerSearchRequest = z.object({
  limit: z.number().int().min(1).max(100).default(25),
  runId: z.string().uuid().optional(),
})

export const reviewPersonRequest = z.object({ review: z.enum(['unreviewed', 'confirmed', 'rejected']) })

export const importLeadsRequest = z.object({
  lines: z.array(z.string().trim().min(1).max(600)).min(1).max(200),
  countryCode: z.string().regex(/^[A-Za-z]{2}$/).optional(),
  preset: z.string().max(40).optional(),
})

export const businessListQuery = z.object({
  ownerKnown: flag.optional(),
  stage: z.enum(LEAD_STAGES).optional(),
  runId: z.string().uuid().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  industry: z.string().max(60).optional(),
  niche: z.string().max(60).optional(),
  city: z.string().max(100).optional(),
  countryCode: z.string().length(2).optional(),
  hasWebsite: flag.optional(),
  hasEmail: flag.optional(),
  hasPhone: flag.optional(),
  contactable: flag.optional(),
  audited: flag.optional(),
  minSeverity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  sort: z.enum(['recent', 'issues', 'health']).default('recent'),
  tech: z.string().max(60).optional(),
  mobileIssue: flag.optional(),
  ...paging,
})

export const businessExportQuery = businessListQuery.omit({ limit: true, offset: true })

export const contactScanRequest = z.object({ thenAudit: z.boolean().default(false) })

export const investigationListQuery = z.object({
  kind: z.enum(['contact_scan', 'website_audit', 'tech_detection', 'competitor_scan', 'browser_audit', 'owner_search']).optional(),
  status: z.enum(['queued', 'running', 'completed', 'failed', 'cancelled']).optional(),
  businessId: z.string().uuid().optional(),
  ...paging,
})

export const bulkContactScanRequest = z.object({
  /** Only leads found by this discovery search. */
  runId: z.string().uuid().optional(),
  limit: z.number().int().min(1).max(500).default(25),
  industry: z.string().max(60).optional(),
  city: z.string().max(100).optional(),
  rescanAfterDays: z.number().int().min(1).max(365).default(30),
  thenAudit: z.boolean().default(false),
})

export const bulkWebsiteAuditRequest = z.object({
  limit: z.number().int().min(1).max(500).default(25),
  industry: z.string().max(60).optional(),
  city: z.string().max(100).optional(),
  auditAfterDays: z.number().int().min(0).max(365).default(30),
})

export const bulkBrowserAuditRequest = z.object({
  limit: z.number().int().min(1).max(50).default(10),
  industry: z.string().max(60).optional(),
  city: z.string().max(100).optional(),
  maxHealth: z.number().int().min(0).max(100).default(84),
  contactable: z.boolean().default(true),
  auditAfterDays: z.number().int().min(0).max(365).default(30),
})