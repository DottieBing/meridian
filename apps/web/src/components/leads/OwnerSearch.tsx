import type { OwnerSearchRunDto } from '@meridian/shared/api-types'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { startOwnerSearch } from '../../lib/api'
import { fmtAgo } from '../../lib/format'
import { useOwnerSearches, useOwnerSearchStatus } from '../../lib/queries'

const PLACES: Record<string, string> = {
  social: 'LinkedIn, Facebook, Instagram, X, TikTok, Threads and YouTube',
  web: 'news and the rest of the web',
  uk_register: 'the UK company register',
}

function describe(r: OwnerSearchRunDto): string {
  if (r.status === 'failed') return 'The search did not work. Check the internet connection and try again.'
  const where = (r.summary?.places ?? []).map((p) => PLACES[p]).filter(Boolean)
  const looked = where.length > 0 ? `Looked on ${where.join(', then ')} ${fmtAgo(r.createdAt)}. ` : ''
  switch (r.summary?.outcome) {
    case 'found':
      return `${looked}Found who to write to.`
    case 'maybe':
      return `${looked}Found a possible name. Open the link to check it before you use it.`
    case 'limit':
      return `${looked}This month’s free searches are used up.`
    case 'quota':
      return 'The search service says your allowance is used up.'
    case 'bad_key':
      return 'The search service did not accept your key. Check it in the .env file, then restart the worker.'
    case 'not_set_up':
      return 'Owner search is not set up in the worker yet. Restart it after adding your key.'
    default:
      return `${looked}Nobody is named as the owner in public.`
  }
}

/** Looks beyond the business's own website. */
export function OwnerSearch({ businessId }: { businessId: string }) {
  const qc = useQueryClient()
  const status = useOwnerSearchStatus()
  const runs = useOwnerSearches(businessId)
  const last = runs.data?.[0]
  const busy = last?.status === 'queued' || last?.status === 'running'
  const wasBusy = useRef(false)
  useEffect(() => {
    if (wasBusy.current && !busy) {
      void qc.invalidateQueries({ queryKey: ['people', businessId] })
      void qc.invalidateQueries({ queryKey: ['businesses'] })
      void qc.invalidateQueries({ queryKey: ['owner-search-status'] })
    }
    wasBusy.current = busy
  }, [busy, businessId, qc])
  const start = useMutation({
    mutationFn: () => startOwnerSearch(businessId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['owner-searches', businessId] }),
  })

  if (!status.data) return null
  const { provider, ukRegister, used, limit } = status.data

  if (!provider && !ukRegister) {
    return (
      <section className="mt-6 border-l-2 border-line pl-4 text-sm">
        <div className="font-medium">Let Meridian search social media for you</div>
        <p className="mt-1 text-muted">
          It can look on LinkedIn, Facebook, Instagram, X, TikTok and the web by itself. It needs a free search key, 1,000
          searches a month, no card.
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>
            Make a free account at{' '}
            <a href="https://app.tavily.com" target="_blank" rel="noreferrer noopener" className="underline">
              app.tavily.com
            </a>{' '}
            and copy your key.
          </li>
          <li>
            Add this line to the <code className="font-mono text-xs">.env</code> file:{' '}
            <code className="font-mono text-xs">TAVILY_API_KEY=your key</code>
          </li>
          <li>Restart the API and the worker.</li>
        </ol>
      </section>
    )
  }

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || start.isPending || (provider !== null && !ukRegister && used >= limit)}
          onClick={() => start.mutate()}
          className="inline-flex items-center gap-2 rounded-md bg-accent px-3.5 py-2 text-sm font-medium text-on-accent disabled:opacity-50"
        >
          <Search size={15} className={busy ? 'animate-pulse' : ''} />
          {busy ? 'Searching…' : last ? 'Search again' : 'Search social media and the web'}
        </button>
        {provider && (
          <span className="text-xs text-muted">
            {used.toLocaleString()} of {limit.toLocaleString()} searches used this month
          </span>
        )}
      </div>
      <div aria-live="polite">
        {!busy && last && <p className="mt-2 text-sm text-muted">{describe(last)}</p>}
        {start.isError && <p className="mt-2 text-xs text-danger">That didn’t start. Is the API running?</p>}
      </div>
    </section>
  )
}
