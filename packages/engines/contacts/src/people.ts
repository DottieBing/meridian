import * as cheerio from 'cheerio'
import type { PersonKind } from '@meridian/db'

export type FoundPerson = {
  name: string
  role: string
  kind: PersonKind
  /** 0-100. At or above SURE the page clearly says so; below it, a person should check first. */
  confidence: number
  source: 'jsonld' | 'card' | 'sentence' | 'search' | 'register'
  pageUrl: string
  context: string
}

export const SURE = 75

const OWNER = /\b(co-?\s?founder|founder|co-?\s?owner|owner|proprietor|proprietress|proprietrix)s?\b/i
const BOSS =
  /\b(c\.?e\.?o\.?|chief executive|managing director|managing partner|president|principal|chair(?:man|woman|person)|executive director|medical director|creative director|clinical director)\b/i
const MANAGER =
  /\b(general manager|marketing (?:manager|director|lead)|head of (?:marketing|digital|operations|sales)|operations (?:manager|director)|director|partner|head (?:chef|teacher)|headmaster|headmistress)\b/i
const NOT_IN_CHARGE = /\b(former(?:ly)?|late|ex|assistant|deputy|vice|retired|past|associate|intern|secretary|regional|board|customer|client|product owner)\b/i

export function kindOf(role: string): PersonKind | null {
  if (NOT_IN_CHARGE.test(role)) return null
  return OWNER.test(role) ? 'owner' : BOSS.test(role) ? 'boss' : MANAGER.test(role) ? 'manager' : null
}

const HONORIFIC =
  /^(?:(?:mr|mrs|ms|miss|dr|prof|engr|arc|barr|pastor|rev|chief|alhaji|alhaja|sir|madam|hon|otunba|prince|princess)\.?\s+)+/i
const PARTICLE = new Set(['de', 'da', 'di', 'del', 'della', 'dos', 'du', 'van', 'von', 'der', 'den', 'la', 'le', 'al', 'el', 'bin', 'ibn', 'ben', 'ter'])
// Words that start with a capital on websites but are never part of a person's name
const NOT_A_NAME = new Set(
  `about our the a an and or of for in on at to with by from your you we us my meet team staff leadership management board
  services service home contact read more learn view all book now shop store news blog welcome who what why how where when
  company business limited ltd llc inc plc group clinic dental hotel hotels restaurant law firm partners associates solutions studio
  studios school academy church foundation ministry international global nigeria lagos abuja london street road avenue city
  founder cofounder owner ceo director manager president partner chairman executive chief officer head senior lead managing
  creative medical general operations marketing sales customer client clients testimonials reviews gallery menu privacy policy
  terms copyright rights reserved follow facebook instagram twitter linkedin email phone call click here message statement
  vision mission values history story quality trusted best new free get started first last name january february march april
  june july august september october november december monday tuesday wednesday thursday friday saturday sunday
  designer developer consultant engineer architect doctor dentist lawyer attorney teacher chef coach photographer artist
  fashion beauty hair skin care health food kitchen travel tours real estate properties property interior design media`.split(/\s+/),
)

const squash = (s: string) => s.replace(/[\s\u00a0]+/g, ' ').trim()
export const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export const normalizePersonName = (name: string): string => fold(name.replace(HONORIFIC, ''))

/** Returns the tidied name when the text is a person's name and nothing else. */
export function asPersonName(raw: string, opts: { allowSingle?: boolean; business?: string } = {}): string | null {
  const text = squash(raw).replace(/[,;:.\u2013-]+$/, '').replace(/,?\s+(?:ph\.?d|mba|esq|bsc|msc|b\.?sc|m\.?sc|dds|bds|mbbs|fcmb|san|jp|md)\.?$/i, '')
  const title = HONORIFIC.exec(text)?.[0] ?? ''
  const words = text.slice(title.length).split(' ').filter(Boolean)
  if (words.length > 5 || words.length === 0) return null
  if (/^(?:I|We|You|He|She|It|They)['\u2019]/.test(words[0] ?? '')) return null // "I'm Ada"
  let real = 0
  for (const [i, w] of words.entries()) {
    if (PARTICLE.has(w.toLowerCase()) && i > 0) continue
    if (/^\p{Lu}\.?$/u.test(w)) continue // an initial
    if (!/^\p{Lu}[\p{L}'\u2019-]+$/u.test(w) || NOT_A_NAME.has(w.toLowerCase().replace(/['\u2019]s$/, ''))) return null
    real++
  }
  if (real === 0 || (words.length < 2 && !title && !opts.allowSingle)) return null
  const bare = words.join(' ')
  if (opts.business && fold(opts.business) === fold(bare)) return null
  // ADA OBI -> Ada Obi. One capitalised word among normal ones is a surname written first: keep it readable below.
  const nice = words.map((w) => (w.length > 2 && w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w))
  const caps = words.filter((w) => w.length > 2 && w === w.toUpperCase())
  const surnameFirst = caps.length === 1 && words.length > 1 && caps[0] === words[0]
  const ordered = surnameFirst ? [...nice.slice(1), nice[0]] : nice
  return squash(`${title}${ordered.join(' ')}`)
}

const tidyRole = (r: string) => squash(r).replace(/^(?:the|our|and|&)\s+/i, '').replace(/[,;:.\u2013|-]+$/, '').slice(0, 80)

/** A short line that is only a job title, such as "Founder & CEO". */
function asRole(line: string): string | null {
  const t = squash(line)
  if (t.length > 60 || t.split(' ').length > 8 || /[.!?]\s|[.!?]$/.test(t.replace(/c\.e\.o\.?/i, 'CEO'))) return null
  if (/\b(is|was|are|has|have|by|from|with|your|we|meet|message|word|letter|become|contact|our)\b/i.test(t)) return null
  // Menu items and headings that only mention owners: "Owner Login", "Villa Owners"
  if (/\b(owners|founders|directors|partners|log ?in|sign ?(?:in|up)|list|profile|area|portal|see|become|corner|zone|property|villa|home|house|pet|car)\b/i.test(t)) return null
  return kindOf(t) ? tidyRole(t) : null
}

type Ld = Record<string, unknown>
const isObj = (v: unknown): v is Ld => typeof v === 'object' && v !== null && !Array.isArray(v)
const many = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
const typeIs = (o: Ld, t: string) => many(o['@type']).includes(t)

const NAME = "(?:(?:Mr|Mrs|Ms|Dr|Prof|Engr|Arc|Barr|Pastor|Chief|Sir)\\.?\\s+)?\\p{Lu}[\\p{L}'\u2019-]+(?:\\s+(?:\\p{Lu}\\.|(?:de|da|van|von|der|al|el|bin)\\b|\\p{Lu}[\\p{L}'\u2019-]+)){1,3}"
const FIRST = "\\p{Lu}[\\p{L}'\u2019-]+(?:\\s+\\p{Lu}[\\p{L}'\u2019-]+){0,3}"
const ROLE_WORDS = '(?:co-?\\s?founder|founder|owner|proprietor|proprietress|CEO|managing director|managing partner)'
const SENTENCES: { re: RegExp; role: (m: RegExpMatchArray) => string; names: (m: RegExpMatchArray) => (string | undefined)[]; single?: boolean }[] = [
  // "founded in 2016 by Ada Obi and Tunde Bello"
  {
    re: new RegExp(`\\b(?:[Ff]ounded|[Ee]stablished|[Ss]tarted|[Oo]wned|[Oo]wned and (?:run|operated|managed))(?: in \\d{4})? by (${NAME})(?:\\s+(?:and|&)\\s+(${NAME}))?`, 'gu'),
    role: (m) => (/^o/i.test(m[0]) ? 'Owner' : 'Founder'), names: (m) => [m[1], m[2]],
  },
  // "our founder, Ada Obi" / "founder and CEO Ada Obi"
  {
    re: new RegExp(`\\b(?:[Oo]ur|[Tt]he|[Ii]ts)\\s+(${ROLE_WORDS}(?:\\s*(?:&|and|/)\\s*${ROLE_WORDS})?),?\\s+(${NAME})`, 'gu'),
    role: (m) => m[1] ?? '', names: (m) => [m[2]],
  },
  // "Ada Obi is the founder of" / "Ada Obi, founder and CEO of"
  {
    re: new RegExp(`(${NAME})(?:,| is| -| \u2013)\\s+(?:the |our )?(${ROLE_WORDS}(?:\\s*(?:&|and|/)\\s*${ROLE_WORDS})?)\\b`, 'gu'),
    role: (m) => m[2] ?? '', names: (m) => [m[1]],
  },
  // "I'm Ada, the founder of" / "My name is Ada Obi and I am the owner"
  {
    re: new RegExp(`\\b(?:I['\u2019]m|I am|[Mm]y name is)\\s+(${FIRST})(?:,| and I am| and I['\u2019]m)\\s+(?:the |a )?(${ROLE_WORDS})\\b`, 'gu'),
    role: (m) => m[2] ?? '', names: (m) => [m[1]], single: true,
  },
]

export type Mention = { name: string; role: string; context: string; old: boolean; single: boolean }

/** Sentences that name an owner or boss of this business, e.g. "founded by Ada Obi". Names are not tidied yet. */
export function namedInText(line: string, businessName: string): Mention[] {
  const out: Mention[] = []
  for (const s of SENTENCES) {
    for (const m of line.matchAll(s.re)) {
      const at = m.index ?? 0
      const around = line.slice(Math.max(0, at - 100), at + m[0].length + 100)
      const near = line.slice(Math.max(0, at - 25), at + m[0].length + 5)
      if (/\b(late|former|formerly|ex-)\b/i.test(near)) continue
      // "owner of ...": it has to be this business, or a plain "the company". Anything else is someone else's.
      const of = /^\s*(?:of|at|behind)\s+([^,.;]{1,60})/u.exec(line.slice(at + m[0].length))?.[1]
      const ours = fold(businessName).split(' ').filter((w) => w.length > 2)
      const generic = /^(?:the|this|our)\s+(?:\p{Ll}+\s+)?(?:company|business|brand|hotel|studio|clinic|practice|firm|restaurant|shop|store|school|agency|salon)\b/u
      if (of && !generic.test(of) && !ours.some((w) => fold(of).includes(w))) continue
      const old = [...around.matchAll(/\b(1[5-9]\d{2})\b/g)].some((y) => Number(y[1]) < 1980)
      for (const n of s.names(m)) if (n) out.push({ name: n, role: s.role(m), context: around, old, single: s.single ?? false })
    }
  }
  return out
}

const PEOPLE_PAGE = /(about|team|our-story|story|who-we-are|founder|leadership|management|meet|staff|directors|partners|attorneys|lawyers|doctors)/i
const BLOCKS = 'p,div,li,ul,td,th,tr,br,h1,h2,h3,h4,h5,h6,section,article,header,address,dd,dt,figure,figcaption,label'
const OTHERS_SPEAKING =
  'blockquote,[class*="testimonial" i],[id*="testimonial" i],[class*="review" i],[id*="review" i],[class*="quote" i],[class*="feedback" i],[class*="comment" i],[class*="author" i]'

function lines($: cheerio.CheerioAPI, selector: string): string[] {
  $(selector).each((_, el) => {
    $(el).before('\n').after('\n')
  })
  return $('body').text().split('\n').map(squash).filter(Boolean)
}

/**
 * Finds the people a page names as owner or leader. It only repeats what the page says: a name and a title have to
 * stand together. Customer quotes are left out, because "Ada Obi, CEO" under a review is somebody else's boss.
 */
export function extractPeople(html: string, pageUrl: string, businessName: string): FoundPerson[] {
  const found: FoundPerson[] = []
  let pathname = '/'
  try {
    pathname = new URL(pageUrl).pathname
  } catch { /* keep the default */ }
  const peoplePage = PEOPLE_PAGE.test(pathname)
  const add = (rawName: string, rawRole: string, source: FoundPerson['source'], confidence: number, context: string, allowSingle = false) => {
    const role = tidyRole(rawRole)
    const kind = kindOf(role)
    const name = asPersonName(rawName, { allowSingle, business: businessName })
    if (kind && name) {
      const nice = role.charAt(0).toUpperCase() + role.slice(1)
      found.push({ name, role: nice, kind, confidence, source, pageUrl, context: squash(context).slice(0, 300) })
    }
  }

  const $ = cheerio.load(html)

  // 1. Structured data the site publishes for search engines
  const walk = (node: unknown, depth: number): void => {
    if (depth > 8) return
    if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1))
    if (!isObj(node)) return
    if (typeIs(node, 'Review') || typeIs(node, 'Article') || typeIs(node, 'BlogPosting') || typeIs(node, 'NewsArticle')) return
    for (const [key, role] of [['founder', 'Founder'], ['founders', 'Founder'], ['owner', 'Owner']] as const) {
      for (const p of many(node[key])) {
        const name = typeof p === 'string' ? p : isObj(p) && !typeIs(p, 'Organization') && typeof p['name'] === 'string' ? p['name'] : null
        if (name) add(name, role, 'jsonld', 90, `${key}: ${name}`)
      }
    }
    if (typeIs(node, 'Person') && typeof node['name'] === 'string' && typeof node['jobTitle'] === 'string') {
      add(node['name'], node['jobTitle'], 'jsonld', 85, `${node['name']}, ${node['jobTitle']}`)
    }
    for (const v of Object.values(node)) walk(v, depth + 1)
  }
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      walk(JSON.parse($(el).html() ?? ''), 0)
    } catch { /* invalid JSON-LD */ }
  })

  $('script, style, noscript, template, nav, select, footer').remove()
  $(OTHERS_SPEAKING).remove()

  // 2. Sentences
  for (const line of lines($, BLOCKS)) {
    for (const m of namedInText(line, businessName)) {
      add(m.name, m.role, 'sentence', m.old ? 40 : peoplePage ? 85 : 78, m.context, m.single)
    }
  }

  // 3. Team cards: a name with a job title above, below or beside it
  const small = lines($, 'span,strong,b,em,a,i,small')
  const base = peoplePage ? 82 : 60
  small.forEach((line, i) => {
    const pair = /^(.{3,50}?)\s*(?:,|\||:|\s[-\u2013\u2014])\s*(.{3,60})$/u.exec(line)
    if (pair) {
      const [, a = '', b = ''] = pair
      if (asRole(b) && asPersonName(a, { business: businessName })) return add(a, b, 'card', base, line)
      if (asRole(a) && asPersonName(b, { business: businessName })) return add(b, a, 'card', base, line)
    }
    const role = asRole(line)
    if (!role) return
    const above = small[i - 1] ?? ''
    const below = small[i + 1] ?? ''
    const isAbove = asPersonName(above, { business: businessName })
    const isBelow = asPersonName(below, { business: businessName })
    if (isAbove) add(above, role, 'card', isBelow && i > 1 && asRole(small[i - 2] ?? '') ? 50 : base, `${above} / ${line}`)
    else if (isBelow) add(below, role, 'card', base - 5, `${line} / ${below}`)
    else if (peoplePage && asPersonName(above, { allowSingle: true, business: businessName })) add(above, role, 'card', 60, `${above} / ${line}`, true)
  })

  return mergePeople(found)
}

const RANK: Record<PersonKind, number> = { owner: 3, boss: 2, manager: 1 }

/** One entry per person: the clearest mention wins, and a name seen in full replaces a first name alone. */
export function mergePeople(all: FoundPerson[]): FoundPerson[] {
  const out = new Map<string, FoundPerson>()
  const sorted = [...all].sort((a, b) => b.confidence - a.confidence || RANK[b.kind] - RANK[a.kind])
  for (const p of sorted) {
    const key = normalizePersonName(p.name)
    if (!out.has(key)) out.set(key, p)
  }
  const keys = [...out.keys()]
  for (const k of keys) if (!k.includes(' ') && keys.some((o) => o !== k && o.split(' ').includes(k))) out.delete(k)
  return [...out.values()].sort((a, b) => RANK[b.kind] - RANK[a.kind] || b.confidence - a.confidence).slice(0, 10)
}

/** How to open an email. Uses a name only when it is certain enough to be safe. */
export function greeting(person: { name: string } | null, businessName: string): string {
  if (!person) return `Hi ${businessName} team,`
  const title = HONORIFIC.exec(person.name)?.[0]?.trim()
  const words = person.name.replace(HONORIFIC, '').split(' ')
  if (title) return `Hello ${title} ${words.at(-1)},`
  return `Hi ${words.find((w) => w.replace('.', '').length > 1) ?? words[0]},`
}
