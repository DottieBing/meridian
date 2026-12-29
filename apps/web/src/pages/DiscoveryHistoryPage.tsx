import { Link, useSearchParams } from 'react-router'
import { RunList } from '../components/discovery/RunList'
import { PageHeader } from '../components/ui/PageHeader'
import { useDiscoveryRuns } from '../lib/queries'

const PAGE_SIZE = 20
const BUTTON = 'rounded-md border border-border px-2.5 py-1 hover:text-text disabled:opacity-40'

export function DiscoveryHistoryPage() {
  const [params, setParams] = useSearchParams()
  const page = Math.max(0, Math.floor(Number(params.get('page') ?? '0')) || 0)
  const runs = useDiscoveryRuns(PAGE_SIZE, page * PAGE_SIZE)
  const total = runs.data?.page.total ?? 0
  const go = (p: number) => setParams(p > 0 ? { page: String(p) } : {})

  return (
    <div className="mx-auto max-w-5xl p-6 lg:p-8">
      <PageHeader title="Discovery History" description="Every search you have run, and what came of it." />
      <div className="mt-6">
        {runs.isPending && <div className="h-24 animate-pulse rounded-xl bg-border" />}
        {runs.isError && <p className="text-sm text-muted">Couldn’t load your searches. Is the API running?</p>}
        {runs.data?.data.length === 0 && (
          <p className="text-sm text-muted">
            Nothing here yet.{' '}
            <Link to="/discover" className="text-text underline">
              Start a search
            </Link>
          </p>
        )}
        {runs.data && runs.data.data.length > 0 && <RunList runs={runs.data.data} />}
      </div>
      {total > PAGE_SIZE && (
        <div className="mt-3 flex items-center justify-between text-xs text-muted">
          <span>
            Page {page + 1} of {Math.ceil(total / PAGE_SIZE)}
          </span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 0} onClick={() => go(page - 1)} className={BUTTON}>
              Previous
            </button>
            <button type="button" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => go(page + 1)} className={BUTTON}>
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
