import type { BusinessFilters, DiscoveryRunDto, InvestigationDto, LeadStage } from '@meridian/shared/api-types'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchActivity,
  fetchAudit,
  fetchAuditRuns,
  fetchBusiness,
  fetchBusinesses,
  fetchDiscoveryRun,
  fetchDiscoveryRuns,
  fetchHealth,
  fetchInsights,
  fetchOwnerSearches,
  fetchOwnerSearchStatus,
  fetchPeople,
  fetchPitch,
  fetchPitches,
  fetchPresets,
  fetchScans,
  fetchWorkspaces,
  startContactScan,
  updateLead,
  startWebsiteAudit,
  fetchTechOptions,
  fetchMobileAudit,
  fetchMobileRuns,
  startMobileAudit,
  fetchReportSettings,
  saveReportSettings,
  uploadReportLogo,
  removeReportLogo,
  fetchInternalReport
} from './api'

export const isActiveScan = (s: InvestigationDto) => s.status === 'queued' || s.status === 'running'

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 15_000,
    retry: false,
  })
}

export function useWorkspaces() {
  return useQuery({ queryKey: ['workspaces'], queryFn: fetchWorkspaces, retry: false })
}

export function usePresets() {
  return useQuery({ queryKey: ['presets'], queryFn: fetchPresets, staleTime: 5 * 60_000 })
}

export const isActiveRun = (r: DiscoveryRunDto) => r.status === 'queued' || r.status === 'running'

export function useDiscoveryRuns(limit: number, offset = 0) {
  return useQuery({
    queryKey: ['discovery-runs', limit, offset],
    queryFn: () => fetchDiscoveryRuns(limit, offset),
    placeholderData: keepPreviousData,
    // Quick while a search is going, slow otherwise so the analysed counts still move
    refetchInterval: (query) => (query.state.data?.data.some(isActiveRun) ? 2000 : 15_000),
    retry: false,
  })
}

export function useDiscoveryRun(id: string) {
  return useQuery({
    queryKey: ['discovery-run', id],
    queryFn: () => fetchDiscoveryRun(id),
    enabled: id.length > 0,
    retry: false,
  })
}

export function useBusinesses(filters: BusinessFilters) {
  return useQuery({
    queryKey: ['businesses', filters],
    queryFn: () => fetchBusinesses(filters),
    placeholderData: keepPreviousData,
    retry: false,
  })
}

export function useBusiness(id: string) {
  return useQuery({
    queryKey: ['business', id],
    queryFn: () => fetchBusiness(id),
    enabled: id.length > 0,
    retry: false,
  })
}

export function useScans(businessId: string) {
  return useQuery({
    queryKey: ['scans', businessId],
    queryFn: () => fetchScans(businessId),
    enabled: businessId.length > 0,
    refetchInterval: (query) => (query.state.data?.some(isActiveScan) ? 2000 : false),
  })
}

export function useStartScan(businessId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => startContactScan(businessId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['scans', businessId] }),
  })
}

export function useAudit(businessId: string) {
  return useQuery({
    queryKey: ['audit', businessId],
    queryFn: () => fetchAudit(businessId),
    enabled: businessId.length > 0,
    retry: false,
  })
}

export function useAuditRuns(businessId: string) {
  return useQuery({
    queryKey: ['audit-runs', businessId],
    queryFn: () => fetchAuditRuns(businessId),
    enabled: businessId.length > 0,
    refetchInterval: (query) => (query.state.data?.some(isActiveScan) ? 2000 : false),
  })
}

export function useStartAudit(businessId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => startWebsiteAudit(businessId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['audit-runs', businessId] }),
  })
}

export function useTechOptions() {
  return useQuery({ queryKey: ['tech-options'], queryFn: fetchTechOptions, staleTime: 60_000, retry: false })
}

export function useMobileAudit(businessId: string) {
  return useQuery({
    queryKey: ['mobile', businessId],
    queryFn: () => fetchMobileAudit(businessId),
    enabled: businessId.length > 0,
    retry: false,
  })
}

export function useMobileRuns(businessId: string) {
  return useQuery({
    queryKey: ['mobile-runs', businessId],
    queryFn: () => fetchMobileRuns(businessId),
    enabled: businessId.length > 0,
    refetchInterval: (query) => (query.state.data?.some(isActiveScan) ? 2000 : false),
  })
}

export function useStartMobileAudit(businessId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => startMobileAudit(businessId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['mobile-runs', businessId] }),
  })
}

export function useReportSettings() {
  return useQuery({ queryKey: ['report-settings'], queryFn: fetchReportSettings })
}

export function useSaveReportSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: saveReportSettings,
    onSuccess: (data) => qc.setQueryData(['report-settings'], data),
  })
}

export function useUploadReportLogo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: uploadReportLogo,
    onSuccess: (data) => qc.setQueryData(['report-settings'], data),
  })
}

export function useRemoveReportLogo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: removeReportLogo,
    onSuccess: (data) => qc.setQueryData(['report-settings'], data),
  })
}

export function useInternalReport(businessId: string) {
  return useQuery({ queryKey: ['internal-report', businessId], queryFn: () => fetchInternalReport(businessId), enabled: businessId.length > 0 })
}

export function useActivity(businessId: string) {
  return useQuery({ queryKey: ['activity', businessId], queryFn: () => fetchActivity(businessId), retry: false })
}

export function useUpdateLead(businessId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { status?: LeadStage; note?: string }) => updateLead(businessId, v),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['business', businessId] }),
        qc.invalidateQueries({ queryKey: ['activity', businessId] }),
        qc.invalidateQueries({ queryKey: ['businesses'] }),
        qc.invalidateQueries({ queryKey: ['discovery-runs'] }),
        qc.invalidateQueries({ queryKey: ['insights'] }),
      ]),
  })
}

export function usePeople(businessId: string) {
  return useQuery({ queryKey: ['people', businessId], queryFn: () => fetchPeople(businessId), retry: false })
}

export function useInsights() {
  return useQuery({ queryKey: ['insights'], queryFn: fetchInsights, retry: false })
}

export function useOwnerSearchStatus() {
  return useQuery({ queryKey: ['owner-search-status'], queryFn: fetchOwnerSearchStatus, retry: false })
}

export function useOwnerSearches(businessId: string) {
  return useQuery({
    queryKey: ['owner-searches', businessId],
    queryFn: () => fetchOwnerSearches(businessId),
    refetchInterval: (query) => (query.state.data?.some((r) => r.status === 'queued' || r.status === 'running') ? 1500 : false),
    retry: false,
  })
}

export function usePitch(businessId: string) {
  return useQuery({ queryKey: ['pitch', businessId], queryFn: () => fetchPitch(businessId), retry: false })
}

export function usePitches(status: 'draft' | 'sent', limit: number, offset: number) {
  return useQuery({
    queryKey: ['pitches', status, limit, offset],
    queryFn: () => fetchPitches(status, limit, offset),
    placeholderData: keepPreviousData,
    retry: false,
  })
}
