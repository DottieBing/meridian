import type { BrandMode } from '@meridian/db'
import { catalogueFor } from './catalogue'
import type { WebsiteScores } from './scores'

export type BusinessReportFinding = {
  code: string
  title: string
  whyItMatters: string
  recommendation: string
  severity: string
  isObjective: boolean
  sourceUrl: string | null
  screenshotPath: string | null
}

export type BusinessReportInput = {
  business: { name: string; city: string | null; niche: string | null }
  website: { domain: string } | null
  isParked: boolean
  parkedDetail: string | null
  scores: WebsiteScores | null
  mobileScores: WebsiteScores | null
  includeMobile: boolean
  findings: {
    id: string
    code: string
    title: string
    severity: string
    isObjective: boolean
    affectedUrl: string | null
    evidence: { sourceUrl: string | null; storagePath?: string | null; kind: string }
  }[]
  /** Include or exclude, by finding code, so the choice survives a re-audit. */
  overrides: Record<string, boolean>
  brand: {
    orgName: string
    contactLine: string
    logoPath: string | null
    brandMode: BrandMode
    showMeridianCredit: boolean
  } | null
}

export type PublicScores = {
  method: string
  health: number
  band: WebsiteScores['band']
  categories: Record<string, number>
}

export type PublicBrand = {
  orgName: string
  contactLine: string
  hasLogo: boolean
  brandMode: BrandMode
  showMeridianCredit: boolean
}

export type BusinessReportDto = {
  business: { name: string; city: string | null; niche: string | null }
  website: { domain: string } | null
  isParked: boolean
  parkedDetail: string | null
  scores: PublicScores | null
  mobileScores: PublicScores | null
  findings: BusinessReportFinding[]
  brand: PublicBrand | null
  generatedAt: string
}

const SEVERITY_RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0 }

/** Observed findings of medium severity or above. Judgement calls are left out unless the operator adds them. */
export function defaultIncluded(f: { severity: string; isObjective: boolean }): boolean {
  return f.isObjective && (SEVERITY_RANK[f.severity] ?? 0) >= 2
}

function publicScores(s: WebsiteScores | null): PublicScores | null {
  if (!s) return null
  return {
    method: s.method,
    health: s.health,
    band: s.band,
    categories: Object.fromEntries(Object.entries(s.categories).map(([name, c]) => [name, c.score])),
  }
}

function publicBrand(b: BusinessReportInput['brand']): PublicBrand | null {
  if (!b) return null
  return {
    orgName: b.orgName,
    contactLine: b.contactLine,
    hasLogo: b.logoPath !== null,
    brandMode: b.brandMode,
    showMeridianCredit: b.showMeridianCredit,
  }
}

/**
 * Builds the business-facing report. Allow-list only: every field is named here and copied across one
 * by one. Anything on the input that is not read below (lead scores, confidence numbers, raw evidence
 * excerpts, internal notes, file names, scoring details) stays out, even if it is added to the input
 * later. Never spread the input or a finding in this file.
 */
export function buildBusinessReport(input: BusinessReportInput): BusinessReportDto {
  const business = { name: input.business.name, city: input.business.city, niche: input.business.niche }
  const website = input.website ? { domain: input.website.domain } : null

  if (input.isParked) {
    return {
      business,
      website,
      isParked: true,
      parkedDetail: input.parkedDetail,
      scores: null,
      mobileScores: null,
      findings: [],
      brand: publicBrand(input.brand),
      generatedAt: new Date().toISOString(),
    }
  }

  const findings: BusinessReportFinding[] = input.findings
    .filter((f) => input.overrides[f.code] ?? defaultIncluded(f))
    .map((f) => {
      const cat = catalogueFor(f.code)
      return {
        code: f.code,
        title: cat?.observed ?? f.title,
        whyItMatters: cat?.whyItMatters ?? '',
        recommendation: cat?.recommendation ?? '',
        severity: f.severity,
        isObjective: f.isObjective,
        sourceUrl: f.evidence.sourceUrl ?? f.affectedUrl,
        screenshotPath: f.evidence.kind === 'screenshot' ? (f.evidence.storagePath ?? null) : null,
      }
    })

  return {
    business,
    website,
    isParked: false,
    parkedDetail: null,
    scores: publicScores(input.scores),
    mobileScores: input.includeMobile ? publicScores(input.mobileScores) : null,
    findings,
    brand: publicBrand(input.brand),
    generatedAt: new Date().toISOString(),
  }
}