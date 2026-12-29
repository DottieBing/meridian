import { useState, type FormEvent } from 'react'
import { fmtAgo } from '../../lib/format'
import { useActivity, useUpdateLead } from '../../lib/queries'
import { stageOf } from '../../lib/stages'

export function ActivityPanel({ businessId }: { businessId: string }) {
  const activity = useActivity(businessId)
  const update = useUpdateLead(businessId)
  const [note, setNote] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const text = note.trim()
    if (text) update.mutate({ note: text }, { onSuccess: () => setNote('') })
  }

  return (
    <div className="max-w-2xl">
      <form onSubmit={submit}>
        <label className="block text-sm font-medium" htmlFor="lead-note">
          Add a note
        </label>
        <textarea
          id="lead-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="What did they say? What should you remember next time?"
          className="mt-1.5 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-line/60"
        />
        <div className="mt-2 flex items-center gap-3">
          <button
            type="submit"
            disabled={!note.trim() || update.isPending}
            className="rounded-md bg-accent px-3.5 py-1.5 text-sm font-medium text-on-accent disabled:opacity-50"
          >
            Save note
          </button>
          {update.isError && <span className="text-xs text-danger">That didn’t save. Is the API running?</span>}
        </div>
      </form>

      <div className="mt-6">
        {activity.isPending && <div className="h-16 animate-pulse rounded bg-border" />}
        {activity.isError && <p className="text-sm text-muted">Couldn’t load the activity.</p>}
        {activity.data?.length === 0 && (
          <p className="text-sm text-muted">
            Nothing yet. When you contact this lead, change where it stands at the top of the page and it will be
            recorded here.
          </p>
        )}
        <ul>
          {activity.data?.map((e) => (
            <li key={e.id} className="border-b border-border py-3 text-sm last:border-b-0">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-medium">
                  {e.toStatus ? `Marked as ${stageOf(e.toStatus).label.toLowerCase()}` : 'Note'}
                </span>
                <time dateTime={e.createdAt} title={new Date(e.createdAt).toLocaleString()} className="shrink-0 text-xs text-muted">
                  {fmtAgo(e.createdAt)}
                </time>
              </div>
              {e.note && <p className="mt-1 whitespace-pre-wrap text-muted">{e.note}</p>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
