import type { PitchKind, PitchStyle } from '@meridian/db'
import { catalogueFor } from '@meridian/website'

/**
 * Writes the message. There is no AI here: it chooses which true things to say, in what order, and joins sentences
 * that a person wrote. So it can only ever mention a problem that was really found.
 */
export type Problem = { code: string; severity: string; isObjective: boolean; confidence: number }
export type Situation =
  | { type: 'website'; problems: Problem[] }
  | { type: 'no_website'; foundOn: string | null }
  | { type: 'not_working'; domain: string }

export type Brief = {
  businessId: string
  businessName: string
  niche: string | null
  place: string | null
  /** False for leads the operator typed in, where "while looking at restaurants in Lagos" would be made up. */
  cameFromSearch: boolean
  greeting: string
  signature: string
  situation: Situation
  /** Around 1. Above it, mentioning this problem has been getting more replies than usual. */
  learned?: Record<string, number>
}
export type Pitch = { subject: string; body: string; problems: string[] }

export const STYLES: PitchStyle[] = ['friendly', 'observational', 'direct', 'consultative']
export const NO_WEBSITE = 'no_website'
export const NOT_WORKING = 'site_not_working'

const NICHES: Record<string, string> = {
  dental: 'dental clinics', clinic: 'clinics', hospital: 'hospitals', pharmacy: 'pharmacies', therapy: 'therapists',
  optician: 'opticians', veterinary: 'vets', beauty_spa: 'salons and spas', hair: 'hair salons', fitness: 'gyms',
  accommodation: 'places to stay', restaurant: 'restaurants', cafe: 'cafes and bakeries', events: 'event businesses',
  travel: 'travel agencies', law: 'law firms', accounting: 'accountants', architecture: 'architects and engineers',
  finance: 'insurance and finance firms', marketing_it: 'agencies', real_estate: 'property businesses', trades: 'trades businesses',
  cleaning: 'cleaning businesses', dealer: 'car dealers', repair: 'car repair shops', fashion: 'fashion stores',
  home: 'home and furniture stores', electronics: 'electronics stores', makers: 'local makers', manufacturing: 'manufacturers',
  creative: 'creative studios', education: 'schools', nonprofit: 'charities', religious: 'places of worship',
  food: 'food shops', gifts: 'gift and hobby shops', logistics: 'delivery companies', wholesale: 'suppliers', agriculture: 'farms',
}

const capsToTitle = (w: string) => (/^\p{Lu}{5,}$/u.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w)

/** "SEA GRILL RESTAURANT LTD - LAGOS" reads like a database. People write "Sea Grill Restaurant". */
export function friendlyName(name: string): string {
  const main = (name.split(/\s+[-\u2013|:]\s+|\s*\|\s*/)[0] ?? name).replace(/,?\s+(ltd|limited|llc|inc|plc|gmbh|llp|nig(?:eria)? ltd)\.?$/i, '').trim()
  const base = main.length >= 3 ? main : name.trim()
  return base === base.toUpperCase() && /\s/.test(base)
    ? base.split(' ').map((w) => (w.length > 2 ? w.charAt(0) + w.slice(1).toLowerCase() : w)).join(' ')
    : base.split(' ').map(capsToTitle).join(' ')
}

type Theme = 'safety' | 'phone' | 'google' | 'working' | 'sharing' | 'upkeep'
function themeOf(code: string): Theme {
  if (code === 'seo.open_graph.missing') return 'sharing'
  if (code.startsWith('security.')) return 'safety'
  if (code.startsWith('seo.') || code === 'a11y.images.alt_missing') return 'google'
  if (code === 'ux.viewport.missing' || code === 'a11y.zoom_disabled' || /^mobile\.(layout\.|overflow)/.test(code)) return 'phone'
  if (code.startsWith('tech.') && code !== 'tech.flash.content') return 'upkeep'
  return 'working'
}

/** Saying both would be saying the same thing twice. */
const SAME: string[][] = [
  ['ux.viewport.missing', 'mobile.layout.not_responsive', 'mobile.overflow.horizontal'],
  ['seo.noindex', 'seo.robots_txt.blocks_all'],
  ['security.tls.invalid_certificate', 'security.https.not_used', 'security.mixed_content'],
  ['seo.title.missing', 'seo.title.duplicate'],
]
const SEVERITY: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0.5 }
const PRIORITY = { now: 3, soon: 2, worth_doing: 1 }

/** The problems worth mentioning, best first: serious, certain, easy to understand, and different from each other. */
export function pickProblems(all: Problem[], max: number, learned: Record<string, number> = {}): string[] {
  const scored = [...new Map(all.map((p) => [p.code, p])).values()]
    .filter((p) => p.isObjective && p.confidence >= 60 && catalogueFor(p.code)?.pitchLine)
    .map((p) => ({
      code: p.code,
      score: (SEVERITY[p.severity] ?? 1) * PRIORITY[catalogueFor(p.code)!.priority] * Math.min(1.6, Math.max(0.6, learned[p.code] ?? 1)),
    }))
    .sort((a, b) => b.score - a.score || a.code.localeCompare(b.code))
  const out: string[] = []
  const clashes = (code: string) => out.some((o) => SAME.some((g) => g.includes(o) && g.includes(code)))
  for (const differentTheme of [true, false]) {
    for (const { code } of scored) {
      if (out.length >= max) return out
      if (out.includes(code) || clashes(code)) continue
      if (differentTheme && out.some((o) => themeOf(o) === themeOf(code))) continue
      out.push(code)
    }
  }
  return out
}

/** Why it matters, said once for the main problem. No numbers and no promises: we do not know their business. */
const WHY: Record<Theme, string[]> = {
  safety: ['Someone visiting for the first time may leave before they get to see what you do.', 'It is the kind of thing that makes a new visitor hesitate, even when the business is a good one.'],
  phone: ['A lot of people will look you up on their phone first, so that is often the version they judge you by.', 'For anyone checking you out on their phone, that is the first impression they get.'],
  google: ['It matters most for people who do not know you yet and are searching for what you offer.', 'People who already know you will still find you. It is the new ones who may not.'],
  working: ['It is a small thing, but it makes the site harder to use than it needs to be.', 'It is easy to miss when you know the site well, but a new visitor will notice.'],
  sharing: ['When a customer recommends you to a friend, that link is the first thing the friend sees.', 'A good preview makes people far more comfortable opening a link.'],
  upkeep: ['It is easy to miss, because you would not see it just by looking at the site.', 'It is better handled now than after something goes wrong.'],
}

export const words = (s: string) => s.split(/\s+/).filter(Boolean).length
const lower = (s: string) => (/^(I|Google|WhatsApp|Facebook)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))

function picker(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  let n = 0
  return <T,>(list: readonly T[], variant: number): T => list[(((h >>> (3 * n++)) >>> 0) + variant) % list.length]!
}

export const OPT_OUT = 'If you would rather not hear from me, just say so and I will not write again.'

export function compose(b: Brief, kind: PitchKind, style: PitchStyle, variant: number): Pitch | null {
  const pick = picker(b.businessId)
  const name = friendlyName(b.businessName)
  const looking = b.cameFromSearch ? `while looking at ${NICHES[b.niche ?? ''] ?? 'businesses'}${b.place ? ` in ${b.place}` : ''}` : null
  const short = kind === 'message'

  let problems: string[]
  let parts: string[]
  let subject: string

  if (b.situation.type === 'website') {
    problems = pickProblems(b.situation.problems, short ? 1 : 3, b.learned)
    if (problems.length === 0) return null
    const lines = problems.map((c) => catalogueFor(c)!.pitchLine!)
    const several = problems.length > 1
    const openers: Record<PitchStyle, string[]> = {
      friendly: looking
        ? [`I came across ${name} ${looking} and spent a few minutes on your website.`, `I found ${name} ${looking}, and had a look around your website.`]
        : [`I came across ${name} and spent a few minutes on your website.`, `I had a look around the ${name} website.`],
      observational: looking
        ? [`I was on your website ${looking}, and noticed something you may not have seen.`, `Something caught my eye on your website ${looking.replace('while looking', 'while I was looking')}.`]
        : ['I was on your website and noticed something you may not have seen.', 'Something caught my eye while I was on your website.'],
      direct: [`I looked at the ${name} website and found ${several ? 'a couple of things' : 'something'} worth fixing.`, `${several ? 'A couple of things' : 'One thing'} on the ${name} website could use a fix.`],
      consultative: looking
        ? [`Is someone looking after the ${name} website at the moment? I found it ${looking}, and wanted to pass something on.`, `Who looks after the ${name} website? I came across it ${looking} and have a few notes that may help.`]
        : [`Is someone looking after the ${name} website at the moment? I had a look at it and wanted to pass something on.`, `Who looks after the ${name} website? I had a look at it and have a few notes that may help.`],
    }
    const offers: Record<PitchStyle, string[]> = {
      friendly: ['I wrote down what I found and how to fix it. Would you like me to send it over?', 'I made a few notes on how to sort this out. Shall I send them to you?'],
      observational: ['I have some notes on what causes it and what would fix it. Would they be useful to you?', 'If it helps, I can send you what I noticed and how to put it right.'],
      direct: ['I can send you what I found, with how to fix it. Do you want it?', 'Shall I send you the details and the fixes?'],
      consultative: ['Would it help if I sent you what I found, with a few suggestions?', 'If you are open to it, I can share my notes and you can decide what is worth doing.'],
    }
    const joins = pick([['On top of that,', 'And'], ['Also,', 'One more thing:'], ['I also noticed that', 'And']] as const, variant)
    const facts = (n: number) =>
      lines.slice(0, n).map((l, i) => (i === 0 ? l : `${joins[i - 1]} ${lower(l)}`)).join(' ')
    const opener = pick(openers[style], variant)
    const why = pick(WHY[themeOf(problems[0]!)], variant)
    const offer = pick(offers[style], variant)
    let used = lines.length
    const build = () => (short ? [opener, facts(1), offer] : [opener, facts(used), why, offer])
    while (used > 1 && words(build().join(' ')) > 118) used--
    problems = problems.slice(0, used)
    parts = build()
    subject = pick(['A quick note about your website', `Something I noticed on the ${name} website`, `The ${name} website`], variant)
  } else {
    const missing = b.situation.type === 'no_website'
    problems = [missing ? NO_WEBSITE : NOT_WORKING]
    const niche = NICHES[b.niche ?? ''] ?? 'what you offer'
    const fact =
      b.situation.type === 'no_website'
        ? b.situation.foundOn
          ? `I found your ${b.situation.foundOn} page, but I could not find a website for you.`
          : 'I could not find a website for you.'
        : `I tried to visit ${b.situation.domain}, but there was no working website there.`
    const opener = looking
      ? pick([`I came across ${name} ${looking}.`, `${name} came up ${looking.replace('while looking', 'while I was looking')}.`], variant)
      : pick([`I came across ${name} and wanted to know more.`, `I was looking up ${name}.`], variant)
    const why = pick(
      [`When someone searches for ${niche}${b.place ? ` in ${b.place}` : ''}, a simple website lets them see what you do, where you are and how to reach you, all in one place.`,
       'People who hear about you often look you up before they get in touch, and right now there is little for them to find.'], variant)
    const offer = missing
      ? pick(['I would be happy to share a few ideas for a simple one that would suit you. Would that be useful?', 'If you have thought about getting one, I can share a few ideas. Would you like that?'], variant)
      : pick(['Is that something you already know about? I can tell you what I saw and what would bring it back.', 'If you did not know, I can explain what I saw and how to get it back up. Would that help?'], variant)
    parts = short ? [opener, fact, offer] : [opener, fact, why, offer]
    subject = missing ? pick([`Finding ${name} online`, `${name} on the web`], variant) : pick(['Your website is not opening', `A problem with the ${name} website`], variant)
  }

  const sign = b.signature.trim()
  const body = short
    ? [b.greeting, parts.join(' '), sign].filter(Boolean).join('\n\n')
    : [
        b.greeting,
        ...(parts.length === 4 ? [parts[0], `${parts[1]} ${parts[2]}`, parts[3]] : parts),
        OPT_OUT,
        sign ? `Best,\n${sign}` : 'Best,',
      ].join('\n\n')
  return { subject: short ? '' : subject, body, problems }
}
