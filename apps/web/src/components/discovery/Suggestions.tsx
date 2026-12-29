import type { InsightsDto } from '@meridian/shared/api-types'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { startDiscovery } from '../../lib/api'
import { placeName } from '../../lib/places'
import { useInsights, usePresets } from '../../lib/queries'

type Suggestion = InsightsDto['suggestions'][number]

function reason({ why, niche }: Suggestion): string {
  const judged = niche.contacted - niche.waiting
  if (judged > 0) {
    const clients = niche.clients > 0 ? `, ${niche.clients} became ${niche.clients === 1 ? 'a client' : 'clients'}` : ''
    return `${niche.replied} of ${judged} you contacted replied${clients}.`
  }
  if (why === 'promising') {
    return niche.withProblems > 0
      ? `${niche.withProblems} of ${niche.checked} websites checked have a serious problem you could fix.`
      : `${niche.reachable} of ${niche.found} leads found elsewhere can be reached.`
  }
  return 'Not tried yet. Worth a test to see how it does.'
}

function Row({ s, label }: { s: Suggestion; label: string }) {
  const qc = useQueryClient()
  const start = useMutation({
    mutationFn: () =>
      startDiscovery({ preset: s.preset, countryCode: s.place.countryCode, ...(s.place.city ? { city: s.place.city } : {}) }),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['discovery-runs'] }),
        qc.invalidateQueries({ queryKey: ['insights'] }),
      ]),
  })
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 last:border-b-0">
      <div className="min-w-0">
        <div className="text-sm font-medium">
          {label} in {placeName(s.place)}
        </div>
        <div className="mt-0.5 text-sm text-muted">{reason(s)}</div>
        {start.isError && <div className="mt-1 text-xs text-danger">Couldn’t start the search. Is the API running?</div>}
      </div>
      <button
        type="button"
        disabled={start.isPending || start.isSuccess}
        onClick={() => start.mutate()}
        className="rounded-md border border-border px-3 py-1.5 text-xs hover:border-line/50 disabled:opacity-50"
      >
        {start.isSuccess ? 'Started' : 'Search this'}
      </button>
    </li>
  )
}

/** What to search next. Shows nothing until there is at least one search to learn a place from. */
export function Suggestions() {
  const insights = useInsights()
  const presets = usePresets()
  const list = insights.data?.suggestions ?? []
  const labelOf = (id: string) => presets.data?.find((p) => p.id === id)?.label ?? id
  const best = insights.data?.needsNewCity
  if (list.length === 0) return null
  return (
    <section className="mt-8">
      <h2 className="text-base font-medium">Try next</h2>
      {best && (
        <p className="mt-1.5 border-l-2 border-line pl-3 text-sm">
          {labelOf(best)} do best for you, and you have searched them in every place so far. Search them in a new city.
        </p>
      )}
      <ul className="mt-1">
        {list.map((s) => (
          <Row
            key={`${s.preset}-${s.place.countryCode}-${s.place.city ?? ''}`}
            s={s}
            label={labelOf(s.preset)}
          />
        ))}
      </ul>
    </section>
  )
}
