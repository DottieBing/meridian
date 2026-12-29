import type { DiscoveryRunDto } from '@meridian/shared/api-types'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RotateCw, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { startBulkAnalyse, startDiscovery } from '../../lib/api'
import { fmtAgo, fmtUptime } from '../../lib/format'
import { placeName } from '../../lib/places'
import { isActiveRun } from '../../lib/queries'
import { Badge, type Tone } from '../ui/Badge'

const ANALYSE_LIMIT = 50
const STUCK_AFTER_S = 20 * 60 // the queue gives up on a search after 15 minutes

const STATUS: Record<DiscoveryRunDto['status'], { label: string; tone: Tone }> = {
  queued: { label: 'Waiting', tone: 'neutral' },
  running: { label: 'Searching', tone: 'lime' },
  completed: { label: 'Done', tone: 'neutral' },
  failed: { label: 'Failed', tone: 'danger' },
}

const SOURCE_NAMES: Record<string, string> = { osm: 'OpenStreetMap', overture: 'Overture' }

/** Why one source gave nothing while the search as a whole still worked. */
function sourceProblem(error: string | undefined): string {
  return error?.startsWith('[too_big]') ? 'area too big for it, add a city' : 'could not be reached, search again to fill the gap'
}

/** The stored error starts with its kind in brackets, e.g. "[timeout] Overpass: ...". */
function explainError(error: string | null, hasCity: boolean): string {
  const kind = /^\[(\w+)\]/.exec(error ?? '')?.[1]
  switch (kind) {
    case 'too_big':
      return 'This area is too big to search in one go. Add a city, state or region and try again.'
    case 'timeout':
    case 'query_error':
      return hasCity
        ? 'The map service took too long to answer. It may be busy, so try again later.'
        : 'The area is probably too big to search in one go. Add a city, state or region and try again.'
    case 'http':
      return 'The map service is busy or down right now. Try again in a few minutes.'
    case 'rate_limited':
      return 'The map service asked us to slow down. Wait a few minutes, then search again.'
    case 'area_not_found':
      return 'We could not find that place on the map. Check the spelling, or try the nearest big town.'
    case 'network':
      return 'We could not reach the map service. Check the internet connection, then search again.'
    default:
      return 'Something went wrong during the search.'
  }
}

function useSecondsSince(iso: string | null, on: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [on])
  return iso ? Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000)) : 0
}

function Count({ n, label }: { n: number; label: string }) {
  return (
    <span className={n === 0 ? 'text-muted' : ''}>
      <span className="font-mono">{n.toLocaleString()}</span> <span className="text-muted">{label}</span>
    </span>
  )
}

const BUTTON =
  'inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs hover:border-line/50 disabled:opacity-50'

export function RunRow({ run, label, workerBusy }: { run: DiscoveryRunDto; label: string; workerBusy: boolean }) {
  const qc = useQueryClient()
  const active = isActiveRun(run)
  const secs = useSecondsSince(run.status === 'running' ? run.startedAt : run.createdAt, active)
  const stuck = run.status === 'running' && secs > STUCK_AFTER_S
  const { leads } = run
  const usable = run.summary?.usable ?? 0
  const sources = run.summary?.sources ?? []
  const imported = run.preset === 'import'
  const mb = sources.reduce((n, x) => n + (x.downloadedMb ?? 0), 0)
  const untracked = run.status === 'completed' && leads.total === 0 && usable > 0
  const saveErrors = run.summary?.errors ?? 0

  const again = useMutation({
    mutationFn: () =>
      startDiscovery({
        preset: run.preset,
        ...(run.countryCode ? { countryCode: run.countryCode } : {}),
        ...(run.city ? { city: run.city } : {}),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['discovery-runs'] }),
  })
  const analyse = useMutation({
    mutationFn: () => startBulkAnalyse({ runId: run.id, limit: ANALYSE_LIMIT }),
  })

  return (
    <li className="border-b border-border px-4 py-4 last:border-b-0">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{label}</span>
            <Badge tone={stuck ? 'warn' : STATUS[run.status].tone}>{stuck ? 'Stopped' : STATUS[run.status].label}</Badge>
          </div>
          <div className="mt-0.5 text-xs text-muted" title={run.summary?.area}>
            {[placeName(run), fmtAgo(run.createdAt)].filter(Boolean).join(' · ')}
          </div>
        </div>

        {!active || stuck ? (
          <div className="flex flex-wrap items-center gap-2">
            {leads.withWebsite > leads.analysed && (
              <button
                type="button"
                disabled={analyse.isPending || analyse.isSuccess}
                onClick={() => analyse.mutate()}
                title={`Checks up to ${ANALYSE_LIMIT} of these websites for contacts and problems`}
                className={BUTTON}
              >
                <Sparkles size={13} /> Check websites
              </button>
            )}
            {!imported && (
              <button type="button" disabled={again.isPending} onClick={() => again.mutate()} className={BUTTON}>
                <RotateCw size={13} /> Search again
              </button>
            )}
            {leads.total > 0 && (
              <Link
                to={`/leads?run=${run.id}`}
                className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-on-accent"
              >
                View {leads.total.toLocaleString()} lead{leads.total === 1 ? '' : 's'}
              </Link>
            )}
          </div>
        ) : null}
      </div>

      {run.status === 'running' && !stuck && (
        <p className="mt-2 text-sm text-muted">
          {leads.total > 0 ? `${leads.total.toLocaleString()} saved so far` : 'Asking every source'} ·{' '}
          {fmtUptime(secs)}. Big areas can take a few minutes.
        </p>
      )}
      {stuck && <p className="mt-2 text-sm text-warn">This search stopped before finishing. Search again to redo it.</p>}
      {run.status === 'queued' && run.error && (
        <p className="mt-2 text-sm text-warn">
          {explainError(run.error, Boolean(run.city))} Meridian will try once more by itself in about a minute.
        </p>
      )}
      {run.status === 'queued' && !run.error && secs > 20 && (
        <p className="mt-2 text-sm text-muted">
          {workerBusy
            ? 'Searches run one at a time. This one starts when the one before it finishes.'
            : 'Nothing has picked this up yet. Check that the worker is running (pnpm dev:worker).'}
        </p>
      )}
      {run.status === 'failed' && (
        <div className="mt-2 text-sm">
          <p className="text-danger">{explainError(run.error, Boolean(run.city))}</p>
          {run.error && (
            <details className="mt-1 text-xs text-muted">
              <summary className="cursor-pointer hover:text-text">Technical details</summary>
              <p className="mt-1 break-words font-mono">{run.error}</p>
            </details>
          )}
        </div>
      )}

      {leads.total > 0 && !active && (
        <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Count n={leads.new} label="new" />
          <Count n={leads.withWebsite} label="with a website" />
          <Count n={leads.reachable} label="with email or phone" />
          <Count n={leads.analysed} label="checked" />
          {leads.analysed > 0 && <Count n={leads.withProblems} label="with serious problems" />}
          {leads.contacted > 0 && <Count n={leads.contacted} label="contacted" />}
          {leads.contacted > 0 && <Count n={leads.replied} label="replied" />}
          {leads.clients > 0 && <Count n={leads.clients} label={leads.clients === 1 ? 'client' : 'clients'} />}
        </div>
      )}
      {run.status === 'completed' && sources.length > 0 && (
        <p className="mt-1.5 text-xs text-muted">
          {sources.map((x, i) => (
            <span key={x.id} className={x.ok ? '' : 'text-warn'}>
              {i > 0 && <span className="text-muted"> · </span>}
              {SOURCE_NAMES[x.id] ?? x.id}: {x.ok ? `${x.found.toLocaleString()} found` : sourceProblem(x.error)}
            </span>
          ))}
          {mb >= 0.1 && ` · ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB of data used`}
        </p>
      )}
      {run.status === 'completed' && usable === 0 && !imported && sources.every((x) => x.ok) && (
        <p className="mt-2 text-sm text-muted">
          None of the sources list a business of this type here. That does not mean there are none.
          Try a bigger area or a related type.
        </p>
      )}
      {untracked && (
        <p className="mt-2 text-sm text-muted">
          Found {usable.toLocaleString()}, but this search is older than the lead links. Search again to see its leads.
        </p>
      )}
      {saveErrors > 0 && (
        <p className="mt-2 text-sm text-warn">
          {saveErrors.toLocaleString()} result{saveErrors === 1 ? '' : 's'} could not be saved.
        </p>
      )}
      {analyse.isSuccess && (
        <p className="mt-2 text-xs text-muted">
          {analyse.data.queued > 0
            ? `Checking ${analyse.data.queued} website${analyse.data.queued === 1 ? '' : 's'}. The counts update as they finish.`
            : 'These websites are already being checked, or were checked in the last 30 days.'}
        </p>
      )}
      {again.data === 'already' && <p className="mt-2 text-xs text-muted">This search is already waiting or running.</p>}
      {(again.isError || analyse.isError) && (
        <p className="mt-2 text-xs text-danger">That didn’t start. Is the API running?</p>
      )}
    </li>
  )
}
