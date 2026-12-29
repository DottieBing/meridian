import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PenLine } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { PageHeader } from '../components/ui/PageHeader'
import { Tabs } from '../components/ui/Tabs'
import { writeManyPitches } from '../lib/api'
import { fmtAgo } from '../lib/format'
import { usePitches } from '../lib/queries'
import { stageOf } from '../lib/stages'

const PAGE = 25
const BUTTON = 'rounded-md border border-border px-2.5 py-1 hover:text-text disabled:opacity-40'

/** The first real sentence, past the greeting. */
const preview = (body: string) => body.split('\n').filter((l) => l.trim())[1] ?? ''

export function OutreachPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const status = params.get('show') === 'sent' ? 'sent' : 'draft'
  const page = Math.max(0, Math.floor(Number(params.get('page') ?? '0')) || 0)
  const list = usePitches(status, PAGE, page * PAGE)
  const total = list.data?.page.total ?? 0
  const show = (s: string, p = 0) => setParams({ ...(s === 'sent' ? { show: 'sent' } : {}), ...(p > 0 ? { page: String(p) } : {}) })
  const many = useMutation({ mutationFn: () => writeManyPitches(), onSuccess: () => qc.invalidateQueries({ queryKey: ['pitches'] }) })

  return (
    <div className="mx-auto max-w-4xl p-6 lg:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Outreach" description="Messages waiting for you to check and send, and the ones you have sent." />
        <button
          type="button"
          disabled={many.isPending}
          onClick={() => many.mutate()}
          title="For leads you have not contacted, whose website was checked and who can be reached"
          className="inline-flex items-center gap-2 rounded-md bg-accent px-3.5 py-2 text-sm font-medium text-on-accent disabled:opacity-50"
        >
          <PenLine size={15} /> {many.isPending ? 'Writing…' : 'Write 25 drafts'}
        </button>
      </div>
      {many.isSuccess && (
        <p className="mt-2 text-sm text-muted">
          {many.data.written > 0
            ? `${many.data.written} draft${many.data.written === 1 ? '' : 's'} ready to check.`
            : 'No lead is ready for a draft. They need a checked website with a real problem, and an email or phone.'}
        </p>
      )}
      {many.isError && <p className="mt-2 text-sm text-danger">Couldn’t write the drafts. Is the API running?</p>}

      <div className="mt-5">
        <Tabs tabs={[{ id: 'draft', label: 'To send' }, { id: 'sent', label: 'Sent' }]} active={status} onChange={(s) => show(s)} />
      </div>
      <div className="mt-2">
        {list.isPending && <div className="mt-3 h-40 animate-pulse rounded bg-border" />}
        {list.isError && <p className="mt-3 text-sm text-muted">Couldn’t load this. Is the API running?</p>}
        {list.data?.data.length === 0 && (
          <p className="mt-3 text-sm text-muted">{status === 'draft' ? 'Nothing waiting. Write some drafts, or open a lead and choose “Write to them”.' : 'You have not sent anything yet.'}</p>
        )}
        <ul>
          {list.data?.data.map((p) => (
            <li key={p.id} className="border-b border-border last:border-b-0">
              <Link to={`/leads/${p.businessId}?tab=pitch`} className="block py-4 hover:bg-surface">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-medium">{p.business}</span>
                  <span className="text-xs text-muted">{status === 'sent' ? `${p.sentVia}, ${fmtAgo(p.sentAt)}` : p.kind === 'email' ? 'Email' : 'WhatsApp or DM'}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-muted">
                  {p.subject && <span className="text-text">{p.subject}. </span>}
                  {preview(p.body)}
                </p>
                {status === 'sent' && (
                  <div className="mt-1.5">
                    <Badge tone={stageOf(p.leadStatus).tone}>{stageOf(p.leadStatus).label}</Badge>
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {total > PAGE && (
        <div className="mt-3 flex items-center justify-between text-xs text-muted">
          <span>
            Page {page + 1} of {Math.ceil(total / PAGE)}
          </span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 0} onClick={() => show(status, page - 1)} className={BUTTON}>
              Previous
            </button>
            <button type="button" disabled={(page + 1) * PAGE >= total} onClick={() => show(status, page + 1)} className={BUTTON}>
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
