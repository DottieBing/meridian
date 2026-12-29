import type { PitchDto, PitchStyleId } from '@meridian/shared/api-types'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, ExternalLink, PenLine } from 'lucide-react'
import { useState } from 'react'
import { dropPitch, editPitch, markPitchSent, saveSignature, writePitch } from '../../lib/api'
import { fmtAgo } from '../../lib/format'
import { openLink, STYLE_LABELS, viaName } from '../../lib/pitch'
import { usePitch } from '../../lib/queries'

const BUTTON = 'inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:border-line/50 disabled:opacity-50'
const MAIN = 'inline-flex items-center gap-2 rounded-md bg-accent px-3.5 py-2 text-sm font-medium text-on-accent disabled:opacity-50'
const FIELD = 'w-full rounded-md border border-border bg-bg px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-line/60'

const NOT_READY: Record<NonNullable<PitchDto['notReady']>, string> = {
  not_checked: 'Press “Analyse website” first. The message is built only from problems we really find.',
  could_not_check: 'We could not read their website, so there is nothing we can say for certain. Look at it yourself.',
  nothing_to_say: 'We found nothing serious on their website. That is good for them, and there is no honest reason to write.',
}

function useSet(businessId: string) {
  const qc = useQueryClient()
  return (d: PitchDto) => {
    qc.setQueryData(['pitch', businessId], d)
    void qc.invalidateQueries({ queryKey: ['pitches'] })
  }
}

function Signature({ businessId, current }: { businessId: string; current: string }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(current === '')
  const [text, setText] = useState(current)
  const save = useMutation({
    mutationFn: () => saveSignature(text),
    onSuccess: () => {
      setOpen(false)
      return Promise.all([qc.invalidateQueries({ queryKey: ['pitch'] }), qc.invalidateQueries({ queryKey: ['pitches'] })])
    },
  })
  if (!open) {
    return (
      <p className="mt-5 text-sm text-muted">
        Signed as “{current.split('\n')[0]}”.{' '}
        <button type="button" onClick={() => setOpen(true)} className="underline hover:text-text">
          Change
        </button>
      </p>
    )
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate()
      }}
      className="mt-6 border-t border-border pt-5"
    >
      <label className="block text-sm font-medium" htmlFor={`sign-${businessId}`}>
        How should your messages be signed?
      </label>
      <p className="mt-0.5 text-sm text-muted">Used on every message from now on, and added to drafts you have not sent.</p>
      <textarea id={`sign-${businessId}`} value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={300} placeholder="Your name" className={`mt-2 ${FIELD}`} />
      <button type="submit" disabled={save.isPending || text.trim() === current} className={`mt-2 ${BUTTON}`}>
        Save
      </button>
      {save.isError && <span className="ml-3 text-xs text-danger">That didn’t save. Is the API running?</span>}
    </form>
  )
}

function Editor({ businessId, siteUrl, d }: { businessId: string; siteUrl: string | undefined; d: PitchDto & { draft: NonNullable<PitchDto['draft']> } }) {
  const set = useSet(businessId)
  const qc = useQueryClient()
  const { draft } = d
  const [subject, setSubject] = useState(draft.subject)
  const [body, setBody] = useState(draft.body)
  const [copied, setCopied] = useState(false)
  const usable = d.recipients.filter((r) => (draft.kind === 'email' ? r.via === 'email' : r.via !== 'email'))
  const [to, setTo] = useState('')
  const target = usable.find((r) => r.value === to) ?? usable[0]
  const dirty = subject !== draft.subject || body !== draft.body

  const rewrite = useMutation({ mutationFn: (v: { kind?: 'email' | 'message'; style?: PitchStyleId }) => writePitch(businessId, v), onSuccess: set })
  const save = useMutation({ mutationFn: () => editPitch(businessId, { subject, body }), onSuccess: set })
  const drop = useMutation({ mutationFn: () => dropPitch(businessId), onSuccess: () => qc.invalidateQueries({ queryKey: ['pitch', businessId] }) })
  const sent = useMutation({
    mutationFn: async () => {
      if (dirty) await editPitch(businessId, { subject, body })
      return markPitchSent(businessId, target ? { via: viaName(target), to: target.value } : { via: 'hand', to: 'them' })
    },
    onSuccess: (r) => {
      set(r)
      for (const k of ['business', 'activity']) void qc.invalidateQueries({ queryKey: [k, businessId] })
      for (const k of ['businesses', 'discovery-runs', 'insights']) void qc.invalidateQueries({ queryKey: [k] })
    },
  })
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }
  const stops = d.checks.filter((c) => c.level === 'stop')
  const warns = d.checks.filter((c) => c.level === 'warn')
  const link = target ? openLink(target, subject, body) : null
  const error = [rewrite, save, drop, sent].find((m) => m.isError)?.error

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <select value={draft.kind} disabled={rewrite.isPending} onChange={(e) => rewrite.mutate({ kind: e.target.value === 'email' ? 'email' : 'message' })} aria-label="Kind of message" className={`${FIELD} !w-auto`}>
          <option value="email">Email</option>
          <option value="message">WhatsApp or DM</option>
        </select>
        <select value={draft.style} disabled={rewrite.isPending} onChange={(e) => rewrite.mutate({ style: e.target.value as PitchStyleId })} aria-label="Style" className={`${FIELD} !w-auto`}>
          {Object.entries(STYLE_LABELS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <button type="button" disabled={rewrite.isPending} onClick={() => rewrite.mutate({})} className={BUTTON}>
          {draft.edited || dirty ? 'Replace with a new version' : 'Another version'}
        </button>
      </div>

      {draft.kind === 'email' && (
        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} aria-label="Subject" placeholder="Subject" className={`mt-4 font-medium ${FIELD}`} />
      )}
      <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} rows={draft.kind === 'email' ? 17 : 9} aria-label="Message" className={`mt-2 leading-relaxed ${FIELD}`} />
      {dirty && (
        <button type="button" disabled={save.isPending} onClick={() => save.mutate()} className={`mt-2 ${BUTTON}`}>
          Save changes
        </button>
      )}

      <ul className="mt-3 space-y-1 text-sm">
        {stops.map((c) => (
          <li key={c.text} className="text-danger">
            {c.text}
          </li>
        ))}
        {warns.map((c) => (
          <li key={c.text} className="text-warn">
            {c.text}
          </li>
        ))}
        {stops.length + warns.length === 0 && <li className="text-line">Looks good to send.</li>}
      </ul>

      <div className="mt-5 border-l-2 border-line pl-4 text-sm">
        <div className="font-medium">Check this yourself before you send it</div>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
          {d.facts.map((f) => (
            <li key={f.code}>{f.text}</li>
          ))}
        </ul>
        {siteUrl && (
          <a href={siteUrl} target="_blank" rel="noreferrer noopener" className="mt-1.5 inline-flex items-center gap-1 underline">
            Open their website <ExternalLink size={12} />
          </a>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {usable.length > 1 && (
          <select value={target?.value ?? ''} onChange={(e) => setTo(e.target.value)} aria-label="Send to" className={`${FIELD} !w-auto max-w-full`}>
            {usable.map((r) => (
              <option key={r.value} value={r.value}>
                {r.via === 'phone' || r.via === 'email' ? r.label : `${r.label}: ${r.value.replace(/^https?:\/\/(www\.)?/, '')}`}
              </option>
            ))}
          </select>
        )}
        {usable.length === 1 && target && <span className="mr-1 text-sm">To {target.via === 'phone' || target.via === 'email' ? target.label : target.value.replace(/^https?:\/\/(www\.)?/, '')}</span>}
        {link && stops.length === 0 && (
          <a href={link.url} target="_blank" rel="noreferrer noopener" onClick={() => target && target.via !== 'email' && target.via !== 'phone' && void copy()} className={MAIN}>
            {link.label} <ExternalLink size={14} />
          </a>
        )}
        <button type="button" onClick={() => void copy()} className={BUTTON}>
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy text'}
        </button>
        <button type="button" disabled={sent.isPending || stops.length > 0} onClick={() => sent.mutate()} className={BUTTON}>
          I sent it
        </button>
        <button type="button" disabled={drop.isPending} onClick={() => drop.mutate()} className="px-2 text-sm text-muted hover:text-text">
          Delete draft
        </button>
      </div>
      {usable.length === 0 && (
        <p className="mt-2 text-sm text-warn">
          {draft.kind === 'email' ? 'We have no email address for them. Try “WhatsApp or DM” above.' : 'We have no phone or social page for them. Try “Email” above.'}
        </p>
      )}
      <p className="mt-2 text-xs text-muted">Meridian never sends anything. You press send in your own app, then “I sent it” so it can learn from the answer.</p>
      {error && <p className="mt-2 text-sm text-danger">{error.message}</p>}
    </div>
  )
}

export function PitchPanel({ businessId, siteUrl }: { businessId: string; siteUrl: string | undefined }) {
  const pitch = usePitch(businessId)
  const set = useSet(businessId)
  const write = useMutation({ mutationFn: () => writePitch(businessId, {}), onSuccess: set })
  const d = pitch.data

  if (pitch.isPending) return <div className="h-40 animate-pulse rounded bg-border" />
  if (pitch.isError || !d) return <p className="text-sm text-muted">Couldn’t load this. Is the API running?</p>
  return (
    <div className="max-w-2xl">
      {d.draft ? (
        // The key makes the boxes start again from the new text whenever a new version is written
        <Editor key={`${d.draft.id}-${d.draft.updatedAt}`} businessId={businessId} siteUrl={siteUrl} d={{ ...d, draft: d.draft }} />
      ) : (
        <div>
          <p className="text-lg font-medium">{d.sent.length > 0 ? 'Write to them again' : 'Write to them'}</p>
          <p className="mt-1 text-sm text-muted">
            {d.notReady ? NOT_READY[d.notReady] : 'A short, honest message about what we found, ready for you to check and send.'}
          </p>
          <button type="button" disabled={d.notReady !== null || write.isPending} onClick={() => write.mutate()} className={`mt-3 ${MAIN}`}>
            <PenLine size={15} /> {write.isPending ? 'Writing…' : 'Write a draft'}
          </button>
          {write.isError && <p className="mt-2 text-sm text-danger">{write.error.message}</p>}
        </div>
      )}
      <Signature key={d.signature} businessId={businessId} current={d.signature} />
      {d.sent.length > 0 && (
        <section className="mt-8">
          <h2 className="font-medium">Already sent</h2>
          <ul className="mt-1">
            {d.sent.map((s) => (
              <li key={s.id} className="border-b border-border py-3 text-sm last:border-b-0">
                <details>
                  <summary className="cursor-pointer">
                    {s.subject || 'Message'} <span className="text-muted">by {s.sentVia}, {fmtAgo(s.sentAt)}</span>
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap text-muted">{s.body}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
