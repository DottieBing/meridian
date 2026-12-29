import type { PersonDto } from '@meridian/shared/api-types'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { addPerson, reviewPerson } from '../../lib/api'
import { usePeople } from '../../lib/queries'
import { Badge } from '../ui/Badge'
import { OwnerSearch } from './OwnerSearch'
import { PitchLine } from './PitchLine'

const FIELD =
  'w-full rounded-md border border-border bg-bg px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-line/60'
const MANUAL: [string, string][] = [
  ['LinkedIn', 'site:linkedin.com'],
  ['Facebook', 'site:facebook.com'],
  ['Instagram', 'site:instagram.com'],
  ['X', 'site:x.com'],
  ['TikTok', 'site:tiktok.com'],
  ['Google', ''],
]
const SMALL = 'rounded-md border border-border px-2.5 py-1 text-xs hover:border-line/50 disabled:opacity-50'

function useRefresh(businessId: string) {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['people', businessId] }),
      qc.invalidateQueries({ queryKey: ['businesses'] }),
    ])
}

function PersonRow({ p, businessId }: { p: PersonDto; businessId: string }) {
  const refresh = useRefresh(businessId)
  const review = useMutation({ mutationFn: (r: PersonDto['review']) => reviewPerson(p.id, r), onSuccess: refresh })
  const byHand = p.evidence.method === 'added-by-hand'
  return (
    <li className={`border-b border-border py-4 last:border-b-0 ${p.review === 'rejected' ? 'opacity-50' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{p.name}</span>
            {p.review === 'confirmed' && <Badge tone="lime">{byHand ? 'Added by you' : 'Confirmed by you'}</Badge>}
            {p.review === 'rejected' && <Badge>Not right</Badge>}
            {p.review === 'unreviewed' && p.staleAt && <Badge tone="warn">No longer on their website</Badge>}
            {p.review === 'unreviewed' && !p.staleAt && !p.sure && <Badge tone="warn">Check first</Badge>}
          </div>
          <div className="mt-0.5 text-sm text-muted">{p.role}</div>
          {p.email && <div className="mt-1 text-sm">{p.email}</div>}
        </div>
        <div className="flex gap-2">
          {p.review === 'unreviewed' ? (
            <>
              <button type="button" disabled={review.isPending} onClick={() => review.mutate('confirmed')} className={SMALL}>
                Right
              </button>
              <button type="button" disabled={review.isPending} onClick={() => review.mutate('rejected')} className={SMALL}>
                Not right
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={review.isPending}
              onClick={() => review.mutate(byHand && p.review === 'confirmed' ? 'rejected' : byHand ? 'confirmed' : 'unreviewed')}
              className={SMALL}
            >
              {byHand && p.review === 'confirmed' ? 'Not right' : 'Undo'}
            </button>
          )}
        </div>
      </div>
      {!byHand && p.evidence.excerpt && <p className="mt-2 text-sm text-muted">{p.evidence.method === 'owner-search:register' ? 'The company register says' : p.evidence.method.startsWith('owner-search') ? 'The search result says' : 'Their page says'}: “{p.evidence.excerpt}”</p>}
      {p.evidence.sourceUrl && (
        <a
          href={p.evidence.sourceUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="mt-1 block truncate text-xs text-muted underline hover:text-text"
        >
          {p.evidence.sourceUrl}
        </a>
      )}
      {review.isError && <p className="mt-1 text-xs text-danger">That didn’t save. Is the API running?</p>}
    </li>
  )
}

export function OwnerPanel({ businessId, businessName, scanned }: { businessId: string; businessName: string; scanned: boolean }) {
  const refresh = useRefresh(businessId)
  const people = usePeople(businessId)
  const [name, setName] = useState('')
  const [role, setRole] = useState('Owner')
  const [url, setUrl] = useState('')
  const add = useMutation({
    mutationFn: () => {
      const link = url.trim()
      return addPerson(businessId, {
        name: name.trim(),
        role: role.trim(),
        ...(link ? { sourceUrl: /^https?:\/\//i.test(link) ? link : `https://${link}` } : {}),
      })
    },
    onSuccess: () => {
      setName('')
      setUrl('')
      return refresh()
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim().length > 1 && role.trim().length > 1 && !add.isPending) add.mutate()
  }
  const search = (site: string) => `https://www.google.com/search?q=${encodeURIComponent(`"${businessName}" (founder OR owner OR CEO) ${site}`.trim())}`

  return (
    <div className="max-w-2xl">
      {people.isPending && <div className="h-24 animate-pulse rounded bg-border" />}
      {people.isError && <p className="text-sm text-muted">Couldn’t load the owner details. Is the API running?</p>}
      {people.data && (
        <>
          <p className="text-lg font-medium">
            {people.data.greetingFor ? `Write to ${people.data.greetingFor}` : 'We don’t know who owns this yet'}
          </p>
          <PitchLine label="Start your email with" text={people.data.greeting} quoted={false} />
          <OwnerSearch businessId={businessId} />
          {people.data.people.length > 0 ? (
            <ul className="mt-5 border-t border-border">
              {people.data.people.map((p) => (
                <PersonRow key={p.id} p={p} businessId={businessId} />
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">
              {scanned
                ? 'We read their website and it does not name an owner or manager.'
                : 'Press “Analyse website” and we will look for the owner on their own pages.'}
            </p>
          )}
        </>
      )}

      <form onSubmit={submit} className="mt-6 border-t border-border pt-5">
        <div className="font-medium">Found the owner somewhere else?</div>
        <p className="mt-0.5 text-sm text-muted">
          Look on{' '}
          {MANUAL.map(([label, site], i) => (
            <span key={label}>
              {i > 0 && (i === MANUAL.length - 1 ? ' or ' : ', ')}
              <a href={search(site)} target="_blank" rel="noreferrer noopener" className="text-text underline">
                {label}
              </a>
            </span>
          ))}
          , then save the name here.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Full name" aria-label="Full name" className={FIELD} />
          <input value={role} onChange={(e) => setRole(e.target.value)} maxLength={80} placeholder="Role" aria-label="Role" className={FIELD} />
        </div>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          maxLength={600}
          placeholder="Link to where you found it (recommended)"
          aria-label="Link to where you found it"
          className={`mt-3 ${FIELD}`}
        />
        <button
          type="submit"
          disabled={name.trim().length < 2 || role.trim().length < 2 || add.isPending}
          className="mt-3 rounded-md bg-accent px-3.5 py-1.5 text-sm font-medium text-on-accent disabled:opacity-50"
        >
          Save person
        </button>
        {add.isError && <p className="mt-2 text-xs text-danger">That didn’t save. Check the link, and that the API is running.</p>}
      </form>
    </div>
  )
}
