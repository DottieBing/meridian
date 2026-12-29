import type { PitchKind } from '@meridian/db'
import { OPT_OUT, words } from './compose'

export type Check = { level: 'ok' | 'warn' | 'stop'; text: string }
export type CheckInput = {
  kind: PitchKind
  subject: string
  body: string
  greeting: string
  signature: string
  problems: string[]
  leadStatus: string
  suppressed: boolean
  canReach: boolean
  /** Days since the website was checked, or null when the message is not about a checked website. */
  auditAgeDays: number | null
  noWebsite: boolean
  /** The message mentions something the latest check of their website no longer finds. */
  outdated: boolean
  sentBefore: number
}

const CLAIMS =
  /\b(guarantee[ds]?|guaranteed|double your|triple your|\d+\s?%|#1|number one|losing (?:money|customers|sales|thousands)|100x|10x|risk[- ]free|act now|limited time|cheapest|last chance)\b/i
const PUSHY = /\b(book a call|schedule a call|jump on a call|quick call|buy now|special offer|discount|asap|urgent(?:ly)?)\b/i

/** The part between the greeting and the sign-off, which is what the reader has to get through. */
export function coreOf(body: string, greeting: string, signature: string): string {
  let t = body.trim()
  if (t.startsWith(greeting)) t = t.slice(greeting.length)
  t = t.replace(OPT_OUT, '')
  const sign = signature.trim()
  if (sign && t.trimEnd().endsWith(sign)) t = t.trimEnd().slice(0, -sign.length)
  return t.replace(/\bBest,\s*$/, '').trim()
}

export function checkPitch(i: CheckInput): Check[] {
  const out: Check[] = []
  const say = (level: Check['level'], text: string) => out.push({ level, text })
  const all = `${i.subject}\n${i.body}`

  if (i.leadStatus === 'do_not_contact') say('stop', 'This lead is marked “Do not contact”.')
  if (i.suppressed) say('stop', 'This business is on your suppression list.')
  if (!i.canReach) say('stop', 'There is no email, phone or social page to send this to.')
  if (/\[[^\]]*\]|\{[^}]*\}|\bundefined\b|\bnull\b/.test(all)) say('stop', 'There is a gap that still needs filling in.')
  if (i.body.trim() === '') say('stop', 'The message is empty.')

  if (i.outdated) say('stop', 'Their website has changed and this message is no longer true. Write a new version.')

  if (i.sentBefore > 0) say('warn', `You already wrote to them ${i.sentBefore === 1 ? 'once' : `${i.sentBefore} times`}.`)
  else if (['contacted', 'replied', 'meeting_booked', 'converted'].includes(i.leadStatus)) say('warn', 'This lead is already marked as contacted.')
  if (i.noWebsite) say('warn', 'Our sources list no website. Search for one yourself first, in case they have one.')
  if (i.auditAgeDays !== null && i.auditAgeDays > 30) say('warn', `Their website was last checked ${i.auditAgeDays} days ago. Analyse it again, as they may have fixed this.`)

  const n = words(coreOf(i.body, i.greeting, i.signature))
  const [min, max] = i.kind === 'email' ? [45, 125] : [20, 75]
  if (n > max) say('warn', `It is ${n} words long. Under ${max} is easier to read.`)
  else if (n < min && n > 0) say('warn', `It is only ${n} words. Say a little more about what you noticed.`)
  else if (n > 0) say('ok', `${n} words, a comfortable length.`)

  const claim = CLAIMS.exec(all)
  if (claim) say('warn', `“${claim[0]}” is a promise or a claim we cannot prove. Take it out.`)
  const pushy = PUSHY.exec(all)
  if (pushy) say('warn', `“${pushy[0]}” sounds like a sales pitch.`)
  if (i.signature.trim() === '') say('warn', 'It is not signed. Add your name below so they know who is writing.')
  else if (!i.body.includes(i.signature.trim().split('\n')[0] ?? '')) say('warn', 'Your name is not in the message.')
  if (i.kind === 'email' && i.subject.trim() === '') say('warn', 'The email has no subject.')
  if (i.kind === 'email' && !/(not write again|rather not hear|unsubscribe|stop writing|opt out)/i.test(i.body)) say('warn', 'Give them an easy way to say no. Many countries require it in business email.')
  if (!i.greeting.endsWith(' team,') && / team,/.test(i.body.trim().split('\n')[0] ?? '')) say('warn', `You now know who to write to. Start with “${i.greeting}” or write a new version.`)
  if (i.greeting.endsWith(' team,')) say('warn', 'You do not know who owns this yet. Try the Owner tab, a name gets more attention.')
  return out
}
