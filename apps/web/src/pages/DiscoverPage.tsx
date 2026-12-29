import { useState } from 'react'
import { Link } from 'react-router'
import { ImportForm } from '../components/discovery/ImportForm'
import { RunList } from '../components/discovery/RunList'
import { SearchForm } from '../components/discovery/SearchForm'
import { Suggestions } from '../components/discovery/Suggestions'
import { PageHeader } from '../components/ui/PageHeader'
import { Tabs } from '../components/ui/Tabs'
import { useDiscoveryRuns } from '../lib/queries'

const RECENT = 8

export function DiscoverPage() {
  const runs = useDiscoveryRuns(RECENT)
  const [mode, setMode] = useState('search')
  const total = runs.data?.page.total ?? 0

  return (
    <div className="mx-auto max-w-5xl p-6 lg:p-8">
      <PageHeader title="Discover Businesses" description="Search any country for the kind of business you want to reach." />

      <div className="mt-5">
        <Tabs
          tabs={[
            { id: 'search', label: 'Search' },
            { id: 'add', label: 'Add your own' },
          ]}
          active={mode}
          onChange={setMode}
        />
      </div>
      <div className="mt-4">
        <div hidden={mode !== 'search'}>
          <SearchForm />
          <p className="mt-2 text-xs text-muted">
            Every search asks two free sources together and joins the duplicates:{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer noopener"
              className="underline hover:text-text"
            >
              © OpenStreetMap contributors
            </a>{' '}
            and{' '}
            <a
              href="https://docs.overturemaps.org/attribution/"
              target="_blank"
              rel="noreferrer noopener"
              className="underline hover:text-text"
            >
              Overture Maps Foundation
            </a>
            , which includes Facebook business pages.
          </p>
        </div>
        <div hidden={mode !== 'add'}>
          <ImportForm />
        </div>
      </div>

      <Suggestions />

      <div className="mt-8 flex items-baseline justify-between">
        <h2 className="text-base font-medium">Recent searches</h2>
        {total > RECENT && (
          <Link to="/discovery-history" className="text-sm text-muted hover:text-text">
            See all {total.toLocaleString()}
          </Link>
        )}
      </div>
      <div className="mt-3">
        {runs.isPending && <div className="h-24 animate-pulse rounded-xl bg-border" />}
        {runs.isError && <p className="text-sm text-muted">Couldn’t load your searches. Is the API running?</p>}
        {runs.data?.data.length === 0 && <p className="text-sm text-muted">Your searches will show up here.</p>}
        {runs.data && runs.data.data.length > 0 && <RunList runs={runs.data.data} />}
      </div>
    </div>
  )
}
