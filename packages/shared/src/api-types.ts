export type HealthResponse = {
  status: 'ok' | 'degraded'
  service: 'meridian-api'
  version: string
  uptimeSeconds: number
  time: string
  checks: {
    database: { ok: boolean; latencyMs: number }
  }
}

export type WorkspaceDto = {
  id: string
  name: string
  createdAt: string
}

export type Paged<T> = {
  data: T[]
  page: { limit: number; offset: number; total: number }
}

export type PresetDto = { id: string; label: string; industry: string; niche: string | null }

export type DiscoveryRunDto = {
  id: string
  preset: string
  countryCode: string | null
  city: string | null
  status: 'queued' | 'running' | 'completed' | 'failed'
  attempts: number
  summary: {
    area?: string
    fetched?: number
    usable?: number
    created?: number
    errors?: number
    /** Missing on searches made when there was only one source. */
    sources?: { id: string; ok: boolean; found: number; added: number; error?: string; downloadedMb?: number }[]
  } | null
  error: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  /** Live counts over the leads this search found. All zero for searches made before leads were linked. */
  leads: {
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
}

export type LeadStage =
  | 'discovered' | 'contacted' | 'replied' | 'meeting_booked' | 'converted'
  | 'unresponsive' | 'not_suitable' | 'do_not_contact'

export type LeadEventDto = {
  id: string
  fromStatus: string | null
  toStatus: string | null
  note: string | null
  createdAt: string
}

export type PersonDto = {
  id: string
  name: string
  role: string
  kind: 'owner' | 'boss' | 'manager'
  confidence: number
  /** Clear enough to use the name in an email. */
  sure: boolean
  review: 'unreviewed' | 'confirmed' | 'rejected'
  staleAt: string | null
  /** A published address that carries this person's name. Never guessed. */
  email: string | null
  evidence: { method: string; sourceUrl: string | null; excerpt: string | null; capturedAt: string }
}

export type OwnerSearchStatusDto = { provider: 'tavily' | 'brave' | null; ukRegister: boolean; used: number; limit: number }

export type OwnerSearchRunDto = {
  id: string
  status: string
  error: string | null
  createdAt: string
  summary: {
    outcome?: 'found' | 'maybe' | 'nothing' | 'limit' | 'not_set_up' | 'bad_key' | 'quota'
    places?: ('social' | 'web' | 'uk_register')[]
    people?: number
  } | null
}

export type PitchStyleId = 'friendly' | 'observational' | 'direct' | 'consultative'
export type PitchRowDto = {
  id: string
  kind: 'email' | 'message'
  style: PitchStyleId
  subject: string
  body: string
  edited: boolean
  sentVia: string | null
  sentTo: string | null
  sentAt: string | null
  updatedAt: string
}
export type PitchListItem = PitchRowDto & { businessId: string; business: string; leadStatus: string }
export type PitchDto = {
  draft: PitchRowDto | null
  sent: PitchRowDto[]
  notReady: 'not_checked' | 'could_not_check' | 'nothing_to_say' | null
  recipients: { via: 'email' | 'phone' | 'instagram' | 'facebook' | 'social'; value: string; label: string }[]
  signature: string
  checks: { level: 'ok' | 'warn' | 'stop'; text: string }[]
  /** What the message rests on, in plain words. */
  facts: { code: string; text: string }[]
}
export type LessonDto = { key: string; sent: number; waiting: number; replied: number; factor: number; text?: string }

export type PeopleDto = { people: PersonDto[]; greeting: string; greetingFor: string | null }

export type TallyDto = {
  found: number
  reachable: number
  checked: number
  withProblems: number
  contacted: number
  waiting: number
  replied: number
  clients: number
}
export type RankedDto = TallyDto & { key: string; relative: number; trust: 'none' | 'early' | 'fair' | 'good' }
export type InsightsDto = {
  method: string
  waitDays: number
  total: TallyDto
  niches: RankedDto[]
  countries: RankedDto[]
  suggestions: {
    preset: string
    place: { countryCode: string; city: string | null }
    why: 'proven' | 'promising' | 'new'
    niche: TallyDto
  }[]
  pitch: { sent: number; problems: LessonDto[]; styles: LessonDto[] }
  /** The best niche, when every known place has been searched for it. */
  needsNewCity: string | null
}

export type ImportResultDto = {
  runId: string | null
  added: number
  known: number
  rejected: { line: string; reason: string }[]
}

export type BusinessFilters = {
  ownerKnown?: boolean
  stage?: LeadStage
  runId?: string
  q?: string
  industry?: string
  hasWebsite?: boolean
  hasEmail?: boolean
  hasPhone?: boolean
  contactable?: boolean
  audited?: boolean
  minSeverity?: 'low' | 'medium' | 'high' | 'critical'
  sort?: 'recent' | 'issues' | 'health'
  limit: number
  offset: number
  tech?: string
  mobileIssue?: boolean
}

export type BusinessAuditSummary = {
  outcome: string | null
  issueWeight: number
  issueCount: number
  signals: string[]
  health: number | null
}

export type BusinessListItem = {
  owner: string | null
  id: string
  name: string
  industry: string | null
  niche: string | null
  city: string | null
  countryCode: string | null
  status: string
  firstSeenAt: string
  lastSeenAt: string
  website: string | null
  emailCount: number
  phoneCount: number
  locationCount: number
  contactable: boolean
  audit: BusinessAuditSummary | null
  platform: string | null
  scores: { contactability: number; completeness: number }
  mobile: { signals: string[]; health: number | null } | null
}

export type ContactType = 'email' | 'phone' | 'social' | 'contact_form' | 'address'

export type ContactDto = {
  id: string
  type: ContactType
  value: string
  classification: 'business' | 'personal' | 'unknown'
  role: string | null
  confidence: number
  validation: {
    syntaxValid?: boolean
    domainResolves?: boolean
    hasMx?: boolean | null
    checkedAt?: string
  } | null
  staleAt: string | null
  firstSeenAt: string
  lastSeenAt: string
  evidence: {
    kind: string
    method: string
    sourceUrl: string | null
    capturedAt: string
  }
}

export type LocationDto = {
  id: string
  label: string | null
  addressLine: string | null
  city: string | null
  region: string | null
  postalCode: string | null
  countryCode: string | null
  latitude: number | null
  longitude: number | null
  isPrimary: boolean
}

export type WebsiteDto = {
  id: string
  url: string
  domain: string
  isPrimary: boolean
  status: string
  lastCheckedAt: string | null
  staleAt: string | null
}

export type SourceDto = {
  provider: string
  externalId: string
  url: string | null
  fetchedAt: string
}

export type BusinessDetail = {
  id: string
  name: string
  industry: string | null
  niche: string | null
  city: string | null
  region: string | null
  countryCode: string | null
  status: string
  firstSeenAt: string
  lastSeenAt: string
  locations: LocationDto[]
  websites: WebsiteDto[]
  contacts: ContactDto[]
  sources: SourceDto[]
}

export type ScanSummary = {
  outcome?: string
  error?: string | null
  durationMs?: number
  found?: Record<string, number>
  newContacts?: number
  updatedContacts?: number
  pages?: unknown[]
  skipped?: unknown[]
  siteUrl?: string
}

export type InvestigationDto = {
  id: string
  businessId: string
  kind: string
  status: string
  summary: ScanSummary | null
  error: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
}

export type FindingSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical'

export type ReportPriority = 'now' | 'soon' | 'worth_doing'

export type ReportCatalogueEntry = {
  observed: string
  whyItMatters: string
  recommendation: string
  priority: ReportPriority
  /** Ready-to-use email sentence, or null when the issue is too minor to email about. Internal only. */
  pitchLine: string | null
}

export type FindingDto = {
  id: string
  code: string
  category: string
  severity: FindingSeverity
  isObjective: boolean
  title: string
  detail: string | null
  affectedUrl: string | null
  confidence: number
  evidence: {
    kind: string
    method: string
    sourceUrl: string | null
    excerpt: string | null
    capturedAt: string
  }
  /** Plain-language version of the finding. null = no entry, show title and detail instead. */
  catalogue: ReportCatalogueEntry | null
}

export type AuditSummary = {
  outcome?: string
  error?: string | null
  mainPage?: string
  pagesAudited?: number
  findings?: number
  bySeverity?: Record<string, number>
  truncatedPages?: number
  durationMs?: number
  scores?: AuditScores
  placeholder?: { kind: string; detail: string }
}

export type AuditDto = {
  investigation: {
    id: string
    status: string
    createdAt: string
    finishedAt: string | null
    summary: AuditSummary | null
  }
  findings: FindingDto[]
  technologies: TechnologyDto[]
}

export type TechnologyDto = {
  id: string
  slug: string
  name: string
  category: string
  version: string | null
  versions: string[]
  detail: string | null
  confidence: number
  via: string
  excerpt: string | null
  sourceUrl: string | null
}

export type AuditScores = {
  method: string
  health: number
  band: 'good' | 'fair' | 'weak' | 'poor'
  categories: Record<string, { score: number; points: number; findings: number; weighted: number }>
  points: { code: string; category: string; points: number }[]
}

export type MobileSummary = {
  outcome?: string
  error?: string | null
  url?: string
  finalUrl?: string
  device?: string
  screenshot?: string | null
  durationMs?: number
  partial?: boolean
  pageText?: string
  measurements?: {
    status: number | null
    loaded: boolean
    lcpMs: number | null
    cls: number | null
    loadMs: number | null
    domContentLoadedMs: number | null
    requests: number
    transferBytes: number
    layoutWidth: number
    overflowPx: number
    scrollable: boolean
    contentLoaded?: boolean
  }
  calibration?: { lcpMs: number | null; loadMs: number | null } | null
  scores?: AuditScores
  bySeverity?: Record<string, number>
}

export type MobileAuditDto = {
  investigation: {
    id: string
    status: string
    createdAt: string
    finishedAt: string | null
    summary: MobileSummary | null
  }
  findings: FindingDto[]
}

export type TechOptionDto = { slug: string; name: string; category: string; sites: number }

export type BrandMode = 'auto' | 'own' | 'cobrand' | 'meridian'

export type ReportSettingsDto = {
  workspaceId: string
  orgName: string
  contactLine: string
  logoPath: string | null
  brandMode: BrandMode
  showMeridianCredit: boolean
  updatedAt: string
}

export const PLACEHOLDER_ORG = 'Your Company Name'

/** Which header a report gets. 'auto' shows Meridian until the user sets a real name or logo. */
export function resolveHeader(s: {
  orgName: string
  logoPath: string | null
  brandMode: BrandMode
}): 'meridian' | 'own' | 'cobrand' {
  if (s.brandMode !== 'auto') return s.brandMode
  const name = s.orgName.trim()
  const customised = s.logoPath !== null || (name !== '' && name !== PLACEHOLDER_ORG)
  return customised ? 'own' : 'meridian'
}

export type ReportFindingDto = FindingDto & {
  evidence: FindingDto['evidence'] & { storagePath?: string | null }
}

export type InternalReportDto = {
  business: Record<string, unknown>
  website: Record<string, unknown> | null
  audit: { id: string; createdAt: string; finishedAt: string | null; summary: AuditSummary | null } | null
  mobile: { id: string; createdAt: string; finishedAt: string | null; summary: MobileSummary | null } | null
  findings: ReportFindingDto[]
  mobileFindings: ReportFindingDto[]
  technologies: { id: string; slug: string; name: string; category: string; version: string | null; confidence: number }[]
  leadScores: { contactability: number; completeness: number }
  reportSettings: ReportSettingsDto | null
  generatedAt: string
}