import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CATALOGUE } from '@meridian/website'
import { checkPitch, coreOf, type CheckInput } from './check'
import { compose, friendlyName, NO_WEBSITE, pickProblems, STYLES, words, type Brief, type Problem } from './compose'
import { bestStyle, factorOf } from './store'

const PITCHABLE = Object.keys(CATALOGUE).filter((c) => CATALOGUE[c]!.pitchLine)
const p = (code: string, severity = 'medium', o: Partial<Problem> = {}): Problem => ({ code, severity, isObjective: true, confidence: 90, ...o })
const brief = (o: Partial<Brief> = {}): Brief => ({
  businessId: '11111111-1111-4111-8111-111111111111', businessName: 'Sea Grill', niche: 'restaurant', place: 'Lagos', cameFromSearch: true,
  greeting: 'Hi Ada,', signature: 'Test Person', situation: { type: 'website', problems: [p('seo.noindex', 'high'), p('ux.viewport.missing', 'high'), p('seo.meta_description.missing')] }, ...o,
})
const BAD = /undefined|null|\{|\}|\s{3,}|\.\.|,,| ,| \.|\bi\b(?! )|\ba [aeiou]/
const checks = (b: Brief, kind: 'email' | 'message', r: { subject: string; body: string; problems: string[] }, o: Partial<CheckInput> = {}) =>
  checkPitch({ kind, ...r, greeting: b.greeting, signature: b.signature, leadStatus: 'discovered', suppressed: false, canReach: true, auditAgeDays: 1, noWebsite: false, outdated: false, sentBefore: 0, ...o })

test('every combination of two problems reads properly, at the right length, in every style', () => {
  let n = 0
  for (const a of PITCHABLE) for (const b of PITCHABLE) {
    if (a === b) continue
    for (const style of STYLES) for (const kind of ['email', 'message'] as const) {
      const variant = n++ % 6
      const br = brief({ businessId: `biz-${n % 97}`, situation: { type: 'website', problems: [p(a, 'high'), p(b)] }, cameFromSearch: n % 3 !== 0, place: n % 5 === 0 ? null : 'Lagos' })
      const r = compose(br, kind, style, variant)!
      assert.doesNotMatch(r.body, BAD, r.body)
      const bad = checks(br, kind, r).filter((c) => c.level !== 'ok')
      assert.deepEqual(bad, [], `${style}/${kind}: ${JSON.stringify(bad)}\n${r.body}`)
      for (const code of r.problems) assert.ok(r.body.toLowerCase().includes(CATALOGUE[code]!.pitchLine!.slice(2, 60).toLowerCase()), `${code} is recorded but not said`)
    }
  }
})

test('only what was found is ever said', () => {
  const r = compose(brief(), 'email', 'friendly', 0)!
  assert.ok(r.problems.every((c) => ['seo.noindex', 'ux.viewport.missing', 'seo.meta_description.missing'].includes(c)))
  assert.equal(compose(brief({ situation: { type: 'website', problems: [] } }), 'email', 'friendly', 0), null)
  assert.equal(compose(brief({ situation: { type: 'website', problems: [p('seo.noindex', 'high', { isObjective: false }), p('ux.viewport.missing', 'high', { confidence: 40 })] } }), 'email', 'friendly', 0), null, 'opinions and doubtful findings are not enough')
})

test('it picks serious and different problems, and never says one thing twice', () => {
  assert.deepEqual(pickProblems([p('seo.title.duplicate'), p('seo.noindex', 'high'), p('seo.robots_txt.blocks_all', 'high'), p('ux.viewport.missing', 'high'), p('mobile.layout.not_responsive', 'high')], 3), ['mobile.layout.not_responsive', 'seo.noindex', 'seo.title.duplicate'])
  assert.deepEqual(pickProblems([p('seo.canonical.missing', 'high')], 3), [], 'too minor to write to someone about')
})

test('what gets replies is mentioned first, but cannot push out something far more serious', () => {
  const two = [p('seo.meta_description.missing'), p('a11y.images.alt_missing')]
  assert.equal(pickProblems(two, 1, { 'seo.meta_description.missing': 1.5 })[0], 'seo.meta_description.missing')
  assert.equal(pickProblems(two, 1, { 'a11y.images.alt_missing': 1.5 })[0], 'a11y.images.alt_missing')
  assert.equal(pickProblems([p('security.tls.invalid_certificate', 'critical'), p('seo.h1.missing')], 1, { 'seo.h1.missing': 9 })[0], 'security.tls.invalid_certificate')
})

test('leads you typed in are not told a story about how you found them', () => {
  for (const s of STYLES) for (let v = 0; v < 4; v++) assert.doesNotMatch(compose(brief({ cameFromSearch: false }), 'email', s, v)!.body, /while looking/)
})

test('businesses without a website', () => {
  for (let v = 0; v < 4; v++) {
    const b = brief({ situation: { type: 'no_website', foundOn: 'Instagram' } })
    const r = compose(b, 'email', 'friendly', v)!
    assert.deepEqual(r.problems, [NO_WEBSITE])
    assert.match(r.body, /found your Instagram page, but I could not find a website/)
    assert.doesNotMatch(`${r.subject} ${r.body}`, /your website/)
    assert.ok(checks(b, 'email', r, { noWebsite: true }).some((c) => c.level === 'warn' && c.text.includes('Search for one yourself')))
  }
})

test('versions differ, and the same request gives the same text', () => {
  assert.notEqual(compose(brief(), 'email', 'friendly', 0)!.body, compose(brief(), 'email', 'friendly', 1)!.body)
  assert.equal(compose(brief(), 'email', 'direct', 2)!.body, compose(brief(), 'email', 'direct', 2)!.body)
})

test('names as people write them', () => {
  assert.equal(friendlyName('SEA GRILL RESTAURANT LTD'), 'Sea Grill Restaurant')
  assert.equal(friendlyName('Ada Styles - Lagos Branch'), 'Ada Styles')
  assert.equal(friendlyName('KFC'), 'KFC')
  assert.equal(friendlyName('Coca-Cola'), 'Coca-Cola')
})

test('checks stop what must not go out and flag what should not', () => {
  const b = brief()
  const r = compose(b, 'email', 'friendly', 0)!
  const has = (o: Partial<CheckInput>, level: string, t: string) => assert.ok(checks(b, 'email', r, o).some((c) => c.level === level && c.text.includes(t)), t)
  has({ leadStatus: 'do_not_contact' }, 'stop', 'Do not contact')
  has({ outdated: true }, 'stop', 'no longer true')
  has({ body: r.body.replace('Hi Ada,', 'Hi Sea Grill team,') }, 'warn', 'You now know who')
  has({ suppressed: true }, 'stop', 'suppression')
  has({ body: 'Hi [name]' }, 'stop', 'gap')
  has({ body: `${r.body} We guarantee more sales.` }, 'warn', 'cannot prove')
  has({ body: `${r.body} You are losing customers.` }, 'warn', 'cannot prove')
  has({ signature: '' }, 'warn', 'not signed')
  has({ auditAgeDays: 45 }, 'warn', '45 days ago')
  has({ greeting: 'Hi Sea Grill team,' }, 'warn', 'Owner tab')
  has({ sentBefore: 1 }, 'warn', 'already wrote')
  assert.ok(words(coreOf(r.body, b.greeting, b.signature)) < words(r.body))
})

test('learning: small numbers barely move it, and new styles still get a chance', () => {
  assert.ok(factorOf({ sent: 1, waiting: 0, replied: 1 }, 0.1) < factorOf({ sent: 40, waiting: 0, replied: 16 }, 0.1))
  assert.equal(factorOf({ sent: 5, waiting: 5, replied: 0 }, 0.1), 1, 'waiting is not a no')
  const l = { sent: 50, problems: [], styles: [{ key: 'direct', sent: 40, waiting: 0, replied: 12, factor: 1.8 }] }
  const seen = new Map<string, number>()
  for (let i = 0; i < 400; i++) {
    const s = bestStyle(l, `lead-${i}`)
    seen.set(s, (seen.get(s) ?? 0) + 1)
  }
  assert.ok((seen.get('direct') ?? 0) > 280 && seen.size > 1, JSON.stringify([...seen]))
})
