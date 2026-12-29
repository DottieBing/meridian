import type {
  AuditDto,
  BusinessDetail,
  BusinessFilters,
  BusinessListItem,
  DiscoveryRunDto,
  ImportResultDto,
  InsightsDto,
  LeadEventDto,
  LeadStage,
  OwnerSearchRunDto,
  OwnerSearchStatusDto,
  PeopleDto,
  PersonDto,
  PitchDto,
  PitchListItem,
  PitchStyleId,
  HealthResponse,
  InternalReportDto,
  InvestigationDto,
  Paged,
  PresetDto,
  WorkspaceDto,
  TechOptionDto,
  MobileAuditDto,
  ReportSettingsDto,
  BrandMode,
} from '@meridian/shared/api-types'

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) throw new Error(`Request failed: HTTP ${res.status}`)
  return (await res.json()) as T
}

const postJson = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/health')
  if (!res.ok && res.status !== 503) throw new Error(`Health check failed: HTTP ${res.status}`)
  return (await res.json()) as HealthResponse
}

export async function fetchWorkspaces(): Promise<WorkspaceDto[]> {
  return (await getJson<{ data: WorkspaceDto[] }>('/api/v1/workspaces')).data
}

function businessQuery(f: BusinessFilters, paging: boolean): URLSearchParams {
  const p = new URLSearchParams()
  if (f.runId) p.set('runId', f.runId)
  if (f.ownerKnown !== undefined) p.set('ownerKnown', String(f.ownerKnown))
  if (f.stage) p.set('stage', f.stage)
  if (f.q) p.set('q', f.q)
  if (f.industry) p.set('industry', f.industry)
  if (f.hasWebsite !== undefined) p.set('hasWebsite', String(f.hasWebsite))
  if (f.hasEmail !== undefined) p.set('hasEmail', String(f.hasEmail))
  if (f.hasPhone !== undefined) p.set('hasPhone', String(f.hasPhone))
  if (f.contactable !== undefined) p.set('contactable', String(f.contactable))
  if (f.audited !== undefined) p.set('audited', String(f.audited))
  if (f.minSeverity) p.set('minSeverity', f.minSeverity)
  if (f.sort) p.set('sort', f.sort)
  if (f.tech) p.set('tech', f.tech)
  if (f.mobileIssue !== undefined) p.set('mobileIssue', String(f.mobileIssue))
  if (paging) {
    p.set('limit', String(f.limit))
    p.set('offset', String(f.offset))
  }
  return p
}

export function fetchBusinesses(f: BusinessFilters): Promise<Paged<BusinessListItem>> {
  return getJson<Paged<BusinessListItem>>(`/api/v1/businesses?${businessQuery(f, true).toString()}`)
}

export const businessExportUrl = (f: BusinessFilters): string =>
  `/api/v1/businesses/export.csv?${businessQuery(f, false).toString()}`

export async function startBulkAnalyse(
  opts: { industry?: string; runId?: string; limit?: number } = {},
): Promise<{ queued: number }> {
  const res = await getJson<{ data: { queued: number } }>('/api/v1/contact-scans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ limit: 25, thenAudit: true, ...opts }),
  })
  return res.data
}

export type DiscoverySearch = { preset: string; countryCode?: string; city?: string }

/** Starts one search. "already" means the same search is waiting or running, which is not an error. */
export async function startDiscovery(v: DiscoverySearch): Promise<'started' | 'already'> {
  const res = await fetch('/api/v1/discovery/searches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(v),
  })
  if (res.status === 409) {
    const body = (await res.json()) as { error?: string; runId?: string }
    if (body.runId) return 'already'
    throw new Error(body.error ?? 'The search could not be started')
  }
  if (!res.ok) throw new Error(`Request failed: HTTP ${res.status}`)
  return 'started'
}

const jsonPost = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export async function importLeads(v: { lines: string[]; countryCode?: string; preset?: string }): Promise<ImportResultDto> {
  return (await getJson<{ data: ImportResultDto }>('/api/v1/discovery/imports', jsonPost(v))).data
}

export async function fetchActivity(businessId: string): Promise<LeadEventDto[]> {
  return (await getJson<{ data: LeadEventDto[] }>(`/api/v1/businesses/${businessId}/activity`)).data
}

export async function updateLead(businessId: string, v: { status?: LeadStage; note?: string }): Promise<void> {
  await getJson(`/api/v1/businesses/${businessId}/activity`, jsonPost(v))
}

export async function fetchPeople(businessId: string): Promise<PeopleDto> {
  return (await getJson<{ data: PeopleDto }>(`/api/v1/businesses/${businessId}/people`)).data
}

export async function fetchOwnerSearchStatus(): Promise<OwnerSearchStatusDto> {
  return (await getJson<{ data: OwnerSearchStatusDto }>('/api/v1/owner-search')).data
}

export async function fetchOwnerSearches(businessId: string): Promise<OwnerSearchRunDto[]> {
  const p = new URLSearchParams({ businessId, kind: 'owner_search', limit: '1' })
  return (await getJson<{ data: OwnerSearchRunDto[] }>(`/api/v1/investigations?${p.toString()}`)).data
}

export async function startOwnerSearch(businessId: string): Promise<void> {
  await getJson(`/api/v1/businesses/${businessId}/owner-search`, postJson)
}

export async function startBulkOwnerSearch(runId?: string): Promise<{ queued: number; limitReached: boolean }> {
  return (
    await getJson<{ data: { queued: number; limitReached: boolean } }>('/api/v1/owner-searches', jsonPost({ limit: 25, ...(runId ? { runId } : {}) }))
  ).data
}

export async function addPerson(businessId: string, v: { name: string; role: string; sourceUrl?: string }): Promise<void> {
  await getJson(`/api/v1/businesses/${businessId}/people`, jsonPost(v))
}

export async function reviewPerson(id: string, review: PersonDto['review']): Promise<void> {
  await getJson(`/api/v1/people/${id}/review`, { ...jsonPost({ review }), method: 'PUT' })
}

export async function fetchInsights(): Promise<InsightsDto> {
  return (await getJson<{ data: InsightsDto }>('/api/v1/insights')).data
}

export function fetchDiscoveryRuns(limit: number, offset: number): Promise<Paged<DiscoveryRunDto>> {
  return getJson<Paged<DiscoveryRunDto>>(`/api/v1/discovery/runs?limit=${limit}&offset=${offset}`)
}

export async function fetchDiscoveryRun(id: string): Promise<DiscoveryRunDto> {
  return (await getJson<{ data: DiscoveryRunDto }>(`/api/v1/discovery/runs/${id}`)).data
}

export async function fetchBusiness(id: string): Promise<BusinessDetail> {
  return (await getJson<{ data: BusinessDetail }>(`/api/v1/businesses/${id}`)).data
}

export async function fetchPresets(): Promise<PresetDto[]> {
  return (await getJson<{ data: PresetDto[] }>('/api/v1/discovery/presets')).data
}

async function fetchRuns(businessId: string, kind: string, limit: number): Promise<InvestigationDto[]> {
  const p = new URLSearchParams({ businessId, kind, limit: String(limit) })
  return (await getJson<{ data: InvestigationDto[] }>(`/api/v1/investigations?${p.toString()}`)).data
}

export const fetchScans = (businessId: string) => fetchRuns(businessId, 'contact_scan', 10)
export const fetchAuditRuns = (businessId: string) => fetchRuns(businessId, 'website_audit', 5)

export async function startContactScan(businessId: string, thenAudit = true): Promise<{ investigationId: string }> {
  return (
    await getJson<{ data: { investigationId: string } }>(`/api/v1/businesses/${businessId}/contact-scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ thenAudit }),
    })
  ).data
}

export async function startWebsiteAudit(businessId: string): Promise<{ investigationId: string }> {
  return (
    await getJson<{ data: { investigationId: string } }>(`/api/v1/businesses/${businessId}/website-audit`, postJson)
  ).data
}

export async function fetchAudit(businessId: string): Promise<AuditDto | null> {
  return (await getJson<{ data: AuditDto | null }>(`/api/v1/businesses/${businessId}/audit`)).data
}

export async function fetchTechOptions(): Promise<TechOptionDto[]> {
  return (await getJson<{ data: TechOptionDto[] }>('/api/v1/technologies')).data
}

export const fetchMobileRuns = (businessId: string) => fetchRuns(businessId, 'browser_audit', 5)

export async function startMobileAudit(businessId: string): Promise<{ investigationId: string }> {
  return (
    await getJson<{ data: { investigationId: string } }>(`/api/v1/businesses/${businessId}/browser-audit`, postJson)
  ).data
}

export async function fetchMobileAudit(businessId: string): Promise<MobileAuditDto | null> {
  return (await getJson<{ data: MobileAuditDto | null }>(`/api/v1/businesses/${businessId}/browser-audit`)).data
}

export async function fetchReportSettings(): Promise<ReportSettingsDto> {
  return (await getJson<{ data: ReportSettingsDto }>('/api/v1/report-settings')).data
}

export async function saveReportSettings(v: {
  orgName: string
  contactLine: string
  brandMode: BrandMode
  showMeridianCredit: boolean
}): Promise<ReportSettingsDto> {
  return (
    await getJson<{ data: ReportSettingsDto }>('/api/v1/report-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),
    })
  ).data
}

export async function uploadReportLogo(file: File): Promise<ReportSettingsDto> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch('/api/v1/report-settings/logo', { method: 'POST', body: form })
  if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status}`)
  return (await res.json()).data
}

export async function removeReportLogo(): Promise<ReportSettingsDto> {
  const res = await fetch('/api/v1/report-settings/logo', { method: 'DELETE' })
  if (!res.ok) throw new Error(`Request failed: HTTP ${res.status}`)
  return (await res.json()).data
}

export async function fetchInternalReport(businessId: string): Promise<InternalReportDto> {
  return (await getJson<{ data: InternalReportDto }>(`/api/v1/businesses/${businessId}/internal-report`)).data
}

/** Like getJson, but keeps the reason the server gives, because these are written for the operator to read. */
async function sendJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (res.status === 204) return undefined as T
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: string }
  if (!res.ok) throw new Error(res.status === 409 && json.error ? json.error : `Request failed: HTTP ${res.status}`)
  return json.data as T
}

const pitchUrl = (businessId: string) => `/api/v1/businesses/${businessId}/pitch`
export const fetchPitch = async (businessId: string) => (await getJson<{ data: PitchDto }>(pitchUrl(businessId))).data
export const writePitch = (businessId: string, v: { kind?: 'email' | 'message'; style?: PitchStyleId }) =>
  sendJson<PitchDto>(pitchUrl(businessId), 'POST', v)
export const editPitch = (businessId: string, v: { subject: string; body: string }) => sendJson<PitchDto>(pitchUrl(businessId), 'PUT', v)
export const dropPitch = (businessId: string) => sendJson<undefined>(pitchUrl(businessId), 'DELETE')
export const markPitchSent = (businessId: string, v: { via: string; to: string }) => sendJson<PitchDto>(`${pitchUrl(businessId)}/sent`, 'POST', v)
export const saveSignature = (signature: string) => sendJson<{ signature: string }>('/api/v1/pitch-settings', 'PUT', { signature })
export const writeManyPitches = (runId?: string) => sendJson<{ written: number; skipped: number }>('/api/v1/pitches', 'POST', { limit: 25, ...(runId ? { runId } : {}) })
export const fetchPitches = (status: 'draft' | 'sent', limit: number, offset: number) =>
  getJson<Paged<PitchListItem>>(`/api/v1/pitches?status=${status}&limit=${limit}&offset=${offset}`)
