import assert from 'node:assert/strict'
import { test } from 'node:test'
import { averages, nicheKey, rank, suggest, trustOf, type Tally } from './learning'
import { PRESETS } from './presets'

const t = (o: Partial<Tally>): Tally => ({
  found: 100, reachable: 50, checked: 40, withProblems: 20, contacted: 0, waiting: 0, replied: 0, clients: 0, ...o,
})
const total = (m: Map<string, Tally>) =>
  [...m.values()].reduce((a, b) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v + b[k as keyof Tally]])) as Tally)
const order = (m: Map<string, Tally>) => rank(m, averages(total(m))).map((r) => r.key)

test('one lucky reply does not beat a niche that keeps replying', () => {
  assert.deepEqual(order(new Map([['lucky', t({ contacted: 1, replied: 1 })], ['steady', t({ contacted: 60, replied: 24 })]])), ['steady', 'lucky'])
})

test('clients count for more than replies', () => {
  assert.equal(order(new Map([['talkers', t({ contacted: 50, replied: 12 })], ['buyers', t({ contacted: 50, replied: 10, clients: 6 })]]))[0], 'buyers')
})

test('people who were only just contacted are not counted as a no', () => {
  const m = new Map([['fresh', t({ contacted: 40, waiting: 40 })], ['ignored', t({ contacted: 40 })]])
  assert.equal(order(m)[0], 'fresh')
  assert.equal(trustOf(m.get('fresh')!), 'none')
})

test('with no results yet, niches with reachable leads and real problems come first', () => {
  assert.equal(order(new Map([['hard', t({ reachable: 5, withProblems: 4 })], ['easy', t({ reachable: 90, withProblems: 35 })]]))[0], 'easy')
})

test('every search type has its own niche, or results would be mixed up', () => {
  const keys = Object.values(PRESETS).map(nicheKey)
  assert.equal(new Set(keys).size, keys.length)
})

test('suggestions favour what works, still try new niches, and never repeat a search', () => {
  const niches = new Map([[nicheKey(PRESETS.restaurant), t({ contacted: 100, replied: 45, clients: 12 })]])
  const known = [{ countryCode: 'NG', city: 'Lagos' }, { countryCode: 'GH', city: 'Accra' }]
  const done = new Set(['restaurant@NG/lagos'])
  let winner = 0
  const others = new Set<string>()
  for (let day = 0; day < 200; day++) {
    const s = suggest({ niches, places: new Map(), known, done, avg: averages(total(niches)), seed: `d${day}`, count: 3 })
    assert.equal(s.length, 3)
    assert.ok(!s.some((x) => x.preset === 'restaurant' && x.place.city === 'Lagos'))
    if (s.some((x) => x.preset === 'restaurant')) winner++
    for (const x of s) others.add(x.preset)
  }
  assert.equal(winner, 200, 'what works is always offered while there is somewhere left to try it')
  assert.ok(others.size > 25, `only ${others.size} niches were ever tried`)
  const again = () => suggest({ niches, places: new Map(), known, done, avg: averages(total(niches)), seed: 'x', count: 3 })
  assert.deepEqual(again(), again(), 'the same day gives the same answer')
})

test('a niche that mostly ignores you is not called proven, and a known city beats the whole country', () => {
  const niches = new Map([
    [nicheKey(PRESETS.restaurant), t({ contacted: 40, replied: 12 })],
    [nicheKey(PRESETS.fashion), t({ contacted: 40, replied: 2 })],
  ])
  const known = [{ countryCode: 'NG', city: null }, { countryCode: 'NG', city: 'Lagos' }, { countryCode: 'MT', city: null }]
  const places = new Map([['MT/', t({ reachable: 1, withProblems: 1 })]])
  const s = suggest({ niches, places, known, done: new Set(), avg: averages(total(niches)), seed: 'a', count: 3 })
  assert.deepEqual(s.map((x) => x.why).slice(0, 2), ['proven', 'promising'])
  assert.ok(s.every((x) => x.place.city === 'Lagos'))
})
