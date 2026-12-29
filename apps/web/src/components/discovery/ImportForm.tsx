import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { importLeads } from '../../lib/api'
import { COUNTRIES } from '../../lib/places'
import { usePresets } from '../../lib/queries'

const MAX_LINES = 200
const FIELD =
  'w-full rounded-md border border-border bg-bg px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-line/60'

/** For sellers no map knows about: online-only stores, Instagram vendors, people working from home. */
export function ImportForm() {
  const qc = useQueryClient()
  const presets = usePresets()
  const [text, setText] = useState('')
  const [country, setCountry] = useState('')
  const [preset, setPreset] = useState('')
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const tooMany = lines.length > MAX_LINES

  const add = useMutation({
    mutationFn: () =>
      importLeads({ lines, ...(country ? { countryCode: country } : {}), ...(preset ? { preset } : {}) }),
    onSuccess: (r) => {
      setText(r.rejected.map((x) => x.line).join('\n')) // leave only what still needs fixing
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['discovery-runs'] }),
        qc.invalidateQueries({ queryKey: ['businesses'] }),
      ])
    },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (lines.length > 0 && !tooMany && !add.isPending) add.mutate()
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <label className="block text-sm">
        <span className="block font-medium">Websites or social pages, one per line</span>
        <span className="mb-1.5 block text-xs text-muted">
          An Instagram handle works too. Add a comma and the name if you know it.
        </span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          spellCheck={false}
          placeholder={'mystore.com\n@instagram.seller\nhttps://facebook.com/somebrand, Some Brand'}
          className={FIELD}
        />
      </label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country" className={FIELD}>
          <option value="">Country (optional)</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={preset} onChange={(e) => setPreset(e.target.value)} aria-label="Type of business" className={FIELD}>
          <option value="">Type of business (optional)</option>
          {(presets.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <span className={`text-xs ${tooMany ? 'text-danger' : 'text-muted'}`}>
          {tooMany ? `That is ${lines.length} lines. Add up to ${MAX_LINES} at a time.` : ''}
        </span>
        <button
          type="submit"
          disabled={lines.length === 0 || tooMany || add.isPending}
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:opacity-50"
        >
          {add.isPending ? 'Adding…' : lines.length > 1 && !tooMany ? `Add ${lines.length} leads` : 'Add lead'}
        </button>
      </div>
      <div aria-live="polite" className="text-sm">
        {add.isSuccess && add.data.runId && (
          <p className="mt-2">
            {add.data.added} added{add.data.known > 0 ? `, ${add.data.known} already in your leads` : ''}.{' '}
            <Link to={`/leads?run=${add.data.runId}`} className="underline">
              View them
            </Link>
          </p>
        )}
        {add.isSuccess && add.data.rejected.length > 0 && (
          <ul className="mt-2 text-xs text-warn">
            {add.data.rejected.slice(0, 10).map((r, i) => (
              <li key={i} className="break-all">
                {r.line}: {r.reason}
              </li>
            ))}
            {add.data.rejected.length > 10 && <li>and {add.data.rejected.length - 10} more</li>}
          </ul>
        )}
        {add.isError && <p className="mt-2 text-xs text-danger">Couldn’t add these. Is the API running?</p>}
      </div>
    </form>
  )
}
