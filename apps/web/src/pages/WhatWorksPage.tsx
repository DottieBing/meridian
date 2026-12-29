import type { LessonDto, RankedDto, TallyDto } from '@meridian/shared/api-types'
import { Link } from 'react-router'
import { Suggestions } from '../components/discovery/Suggestions'
import { PageHeader } from '../components/ui/PageHeader'
import { industryLabel } from '../lib/industries'
import { countryName } from '../lib/places'
import { STYLE_LABELS } from '../lib/pitch'
import { useInsights, usePresets } from '../lib/queries'

const TRUST: Record<RankedDto['trust'], string> = {
  none: 'No answers yet',
  early: 'Too early to trust',
  fair: 'Getting clearer',
  good: 'Enough to trust',
}

const STEPS: { key: keyof TallyDto; label: string }[] = [
  { key: 'found', label: 'Found' },
  { key: 'reachable', label: 'Can be reached' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'replied', label: 'Replied' },
  { key: 'clients', label: 'Clients' },
]

/** Bars drawn to scale against the leads found. Tiny values keep a visible sliver, and the number tells the truth. */
function Funnel({ total }: { total: TallyDto }) {
  return (
    <div className="mt-6 space-y-2.5">
      {STEPS.map(({ key, label }) => (
        <div key={key} className="grid grid-cols-[7.5rem_1fr] items-center gap-3">
          <span className="text-sm text-muted">{label}</span>
          <div className="flex items-center gap-3">
            <div
              className={`h-7 ${key === 'replied' || key === 'clients' ? 'bg-accent' : 'bg-muted/40'}`}
              style={{ width: `${total.found > 0 ? (75 * total[key]) / total.found : 0}%`, minWidth: total[key] > 0 ? 3 : 0 }}
            />
            <span className="text-xl font-medium tabular-nums">{total[key].toLocaleString()}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function Ranking({ title, rows, nameOf }: { title: string; rows: RankedDto[]; nameOf: (key: string) => string }) {
  if (rows.length === 0) return null
  return (
    <section className="mt-10">
      <h2 className="text-base font-medium">{title}</h2>
      <ul className="mt-2">
        {rows.slice(0, 15).map((r) => (
          <li key={r.key} className="border-b border-border py-3 last:border-b-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-medium">{nameOf(r.key)}</span>
              <span className={`text-xs ${r.trust === 'good' ? 'text-line' : 'text-muted'}`}>{TRUST[r.trust]}</span>
            </div>
            <div className="mt-2 h-2 bg-border">
              <div className={`h-full ${r.trust === 'none' ? 'bg-muted/60' : 'bg-accent'}`} style={{ width: `${r.relative}%` }} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-5 text-sm text-muted">
              <span>{r.found.toLocaleString()} found</span>
              <span>{r.reachable.toLocaleString()} can be reached</span>
              {r.checked > 0 && (
                <span>
                  {r.withProblems.toLocaleString()} of {r.checked.toLocaleString()} checked have serious problems
                </span>
              )}
              {r.contacted > 0 && (
                <span className="text-text">
                  {r.replied} of {r.contacted} contacted replied
                  {r.clients > 0 && `, ${r.clients} ${r.clients === 1 ? 'client' : 'clients'}`}
                  {r.waiting > 0 && `, ${r.waiting} still waiting`}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Reply rates drawn to one scale, so the bars can be compared. */
function Lessons({ title, note, rows, nameOf }: { title: string; note: string; rows: LessonDto[]; nameOf: (r: LessonDto) => string }) {
  const rate = (r: LessonDto) => (r.sent - r.waiting > 0 ? r.replied / (r.sent - r.waiting) : 0)
  const top = Math.max(...rows.map(rate), 0.01)
  return (
    <section className="mt-10">
      <h2 className="text-base font-medium">{title}</h2>
      <p className="mt-0.5 text-sm text-muted">{note}</p>
      <ul className="mt-2">
        {rows.slice(0, 10).map((r) => (
          <li key={r.key} className="border-b border-border py-3 last:border-b-0">
            <div>{nameOf(r)}</div>
            <div className="mt-2 h-2 bg-border">
              <div className="h-full bg-accent" style={{ width: `${(100 * rate(r)) / top}%` }} />
            </div>
            <div className="mt-1.5 text-sm text-muted">
              {r.sent - r.waiting > 0 ? `${r.replied} of ${r.sent - r.waiting} replied` : 'No answers yet'}
              {r.waiting > 0 && `, ${r.waiting} still waiting`}
              {r.sent - r.waiting > 0 && r.sent - r.waiting < 10 && '. Too early to trust'}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function WhatWorksPage() {
  const insights = useInsights()
  const presets = usePresets()
  const d = insights.data

  const nicheName = (key: string) => {
    const [industry = '', niche = ''] = key.split('/')
    const preset = presets.data?.find((p) => p.industry === industry && (p.niche ?? '') === niche)
    return preset?.label ?? industryLabel(industry)
  }

  return (
    <div className="mx-auto max-w-4xl p-6 lg:p-8">
      <PageHeader title="What Works" description="Which kinds of business answer you, buy from you, and are worth more of your time." />
      {insights.isPending && <div className="mt-6 h-40 animate-pulse rounded bg-border" />}
      {insights.isError && <p className="mt-6 text-sm text-muted">Couldn’t load this. Is the API running?</p>}
      {d && d.total.found === 0 && (
        <p className="mt-6 text-sm text-muted">
          There is nothing to learn from yet.{' '}
          <Link to="/discover" className="text-text underline">
            Start a search
          </Link>
        </p>
      )}
      {d && d.total.found > 0 && (
        <>
          <Funnel total={d.total} />
          {d.total.contacted === 0 && (
            <p className="mt-5 border-l-2 border-line pl-3 text-sm">
              You have not marked anyone as contacted, so for now the order below only shows which leads are easiest to
              reach and have real problems to fix. Mark leads as you contact them and it will start learning.
            </p>
          )}
          <Suggestions />
          <Ranking title="Best kinds of business" rows={d.niches} nameOf={nicheName} />
          {d.countries.length > 1 && <Ranking title="Best countries" rows={d.countries} nameOf={countryName} />}
          {d.pitch.sent > 0 && (
            <>
              <Lessons title="Problems worth mentioning" note="How often people reply when a message mentions this. Better ones are used more." rows={d.pitch.problems} nameOf={(r) => r.text ?? r.key} />
              <Lessons title="Ways of writing" note="How often each style gets a reply." rows={d.pitch.styles} nameOf={(r) => STYLE_LABELS[r.key as keyof typeof STYLE_LABELS] ?? r.key} />
            </>
          )}
          <details className="mt-10 text-sm text-muted">
            <summary className="cursor-pointer hover:text-text">How is this worked out?</summary>
            <p className="mt-2 max-w-2xl">
              Each bar compares a group with your best one. It multiplies three things: how many leads can be reached,
              how many of the checked websites have a serious problem, and how often people replied or became clients. A
              client counts as three extra replies. Groups with few results are pulled towards your average, so one lucky
              reply does not win. Someone you contacted less than {d.waitDays} days ago counts as waiting, not as a no.
              Method {d.method}.
            </p>
          </details>
        </>
      )}
    </div>
  )
}
