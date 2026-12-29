import type { LeadStage } from '@meridian/shared/api-types'
import type { Tone } from '../components/ui/Badge'

export const STAGES: { id: LeadStage; label: string; tone: Tone }[] = [
  { id: 'discovered', label: 'Not contacted', tone: 'neutral' },
  { id: 'contacted', label: 'Contacted', tone: 'neutral' },
  { id: 'replied', label: 'Replied', tone: 'lime' },
  { id: 'meeting_booked', label: 'Meeting booked', tone: 'lime' },
  { id: 'converted', label: 'Client', tone: 'lime' },
  { id: 'unresponsive', label: 'No reply', tone: 'warn' },
  { id: 'not_suitable', label: 'Not a fit', tone: 'neutral' },
  { id: 'do_not_contact', label: 'Do not contact', tone: 'danger' },
]

export const isStage = (v: string | null): v is LeadStage => STAGES.some((s) => s.id === v)

export const stageOf = (status: string) =>
  STAGES.find((s) => s.id === status) ?? { id: 'discovered' as const, label: 'Not contacted', tone: 'neutral' as const }
