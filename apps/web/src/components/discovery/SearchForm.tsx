import type { PresetDto } from '@meridian/shared/api-types'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Radar, X } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { startDiscovery } from '../../lib/api'
import { industryLabel } from '../../lib/industries'
import { COUNTRIES, countryName } from '../../lib/places'
import { usePresets } from '../../lib/queries'

const MAX_TYPES = 5
const LAST_COUNTRY = 'meridian-last-country'

const FIELD =
  'w-full rounded-md border border-border bg-bg px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-line/60'

function readLastCountry(): string {
  try {
    return localStorage.getItem(LAST_COUNTRY) ?? ''
  } catch {
    return ''
  }
}

export function SearchForm() {
  const qc = useQueryClient()
  const presets = usePresets()
  const [country, setCountry] = useState(readLastCountry)
  const [city, setCity] = useState('')
  const [find, setFind] = useState('')
  const [picked, setPicked] = useState<string[]>([])

  const groups = useMemo(() => {
    const words = find.trim().toLowerCase()
    const out = new Map<string, PresetDto[]>()
    for (const p of presets.data ?? []) {
      if (words && !`${p.label} ${industryLabel(p.industry)}`.toLowerCase().includes(words)) continue
      out.set(p.industry, [...(out.get(p.industry) ?? []), p])
    }
    return [...out]
  }, [presets.data, find])

  const start = useMutation({
    mutationFn: async () => {
      let started = 0
      let already = 0
      for (const preset of picked) {
        const place = city.trim()
        const r = await startDiscovery({ preset, countryCode: country, ...(place ? { city: place } : {}) })
        if (r === 'started') started++
        else already++
      }
      return { started, already }
    },
    onSuccess: () => setPicked([]),
    // Also after an error: some of the searches may have started before it
    onSettled: () => qc.invalidateQueries({ queryKey: ['discovery-runs'] }),
  })

  const toggle = (id: string) =>
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < MAX_TYPES ? [...cur, id] : cur))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!country || picked.length === 0 || start.isPending) return
    try {
      localStorage.setItem(LAST_COUNTRY, country)
    } catch {
      /* storage blocked: the country just is not remembered */
    }
    start.mutate()
  }

  const labelOf = (id: string) => presets.data?.find((p) => p.id === id)?.label ?? id
  const missing = !country ? 'Choose a country' : picked.length === 0 ? 'Choose at least one type of business' : null

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Country</span>
          <select value={country} onChange={(e) => setCountry(e.target.value)} className={FIELD}>
            <option value="">Choose a country</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">City, state or region</span>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            maxLength={100}
            placeholder="Leave empty for the whole country"
            className={FIELD}
          />
        </label>
      </div>
      {country && !city.trim() && (
        <p className="mt-2 text-xs text-muted">
          Searching all of {countryName(country)} at once can fail if it is a large country. Adding a city is safer.
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-sm font-medium">What kind of business?</div>
          <div className="text-xs text-muted">
            Pick up to {MAX_TYPES}. Each one is its own search, so you can compare them.
          </div>
        </div>
        <input
          value={find}
          onChange={(e) => setFind(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
          placeholder="Filter types"
          aria-label="Filter types of business"
          className="w-full rounded-md border border-border bg-bg px-3 py-1.5 text-sm outline-none placeholder:text-muted focus:border-line/60 sm:w-56"
        />
      </div>

      <div className="mt-3 max-h-80 overflow-y-auto border-y border-border">
        {presets.isPending && <div className="my-3 h-24 animate-pulse rounded bg-border" />}
        {presets.isError && <p className="py-4 text-sm text-danger">Couldn’t load the list. Is the API running?</p>}
        {presets.data && groups.length === 0 && <p className="py-4 text-sm text-muted">No type matches “{find}”.</p>}
        {groups.map(([industry, items]) => (
          <fieldset
            key={industry}
            className="grid gap-x-4 gap-y-2 border-b border-border py-3 last:border-b-0 sm:grid-cols-[11rem_1fr]"
          >
            <legend className="sr-only">{industryLabel(industry)}</legend>
            <div aria-hidden className="pt-1 text-sm text-muted">
              {industryLabel(industry)}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {items.map((p) => {
                const on = picked.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && picked.length >= MAX_TYPES}
                    onClick={() => toggle(p.id)}
                    className={`rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors disabled:opacity-40 ${
                      on ? 'border-accent bg-accent text-on-accent' : 'border-border hover:border-line/50'
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </fieldset>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          {picked.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => toggle(id)}
              aria-label={`Remove ${labelOf(id)}`}
              className="inline-flex items-center gap-1 text-text hover:text-muted"
            >
              {labelOf(id)} <X size={12} />
            </button>
          ))}
          {missing && <span>{missing}</span>}
        </div>
        <button
          type="submit"
          disabled={missing !== null || start.isPending}
          className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-on-accent transition-opacity disabled:opacity-50"
        >
          <Radar size={15} />
          {start.isPending ? 'Starting…' : picked.length > 1 ? `Start ${picked.length} searches` : 'Start search'}
        </button>
      </div>
      <div aria-live="polite">
        {start.isSuccess && start.data.already > 0 && (
          <p className="mt-2 text-xs text-muted">
            {start.data.already} of these {start.data.already === 1 ? 'was' : 'were'} already waiting or running, so
            nothing was duplicated.
          </p>
        )}
        {start.isError && <p className="mt-2 text-xs text-danger">Couldn’t start the search. {start.error.message}</p>}
      </div>
    </form>
  )
}
