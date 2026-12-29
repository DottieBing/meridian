import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseImportLine } from './import'
import { insideArea } from './nominatim'
import { normalizeElement, parseWebsite } from './normalize'
import { normalizePlace, type OvertureRow } from './overture'
import { PRESETS } from './presets'

const place = (o: Partial<OvertureRow>): OvertureRow => ({
  id: 'x', names: { primary: 'Ada Styles' }, confidence: 0.8, operating_status: 'open', websites: null, socials: null,
  emails: null, phones: null, addresses: null, sources: null, ...o,
})
const norm = (o: Partial<OvertureRow>) => normalizePlace(place(o), 'boutique', 3.4, 6.5, 'r')

test('every preset can be searched in both sources and has its own label', () => {
  for (const [id, p] of Object.entries(PRESETS)) {
    assert.ok(p.filters.length > 0 && p.overture.length > 0, id)
    for (const f of p.filters) assert.match(f, /^(\["[^"\]]+"(~?="?|~)?("[^"]*")?\])+$/, `${id}: ${f}`)
  }
  const labels = Object.values(PRESETS).map((p) => p.label)
  assert.equal(new Set(labels).size, labels.length)
})

test('a place outline decides what is inside, including holes', () => {
  const area = {
    bbox: { south: 0, north: 10, west: 0, east: 10 },
    rings: [
      [[0, 0], [10, 0], [10, 10], [0, 0]],
      [[7, 2], [8, 2], [8, 3], [7, 2]],
    ] as [number, number][][],
  }
  assert.equal(insideArea(area, 6, 2), true)
  assert.equal(insideArea(area, 2, 8), false, 'in the box but outside the outline')
  assert.equal(insideArea(area, 7.8, 2.2), false, 'in the hole')
  assert.equal(insideArea({ ...area, rings: [] }, 2, 8), true, 'no outline: the box decides')
})

test('an Overture place keeps its own site first and its social pages as contacts', () => {
  const b = norm({
    websites: ['https://www.facebook.com/ada', 'https://adastyles.ng'], socials: ['https://www.facebook.com/123'],
    emails: ['Hi@AdaStyles.ng', 'nonsense'], phones: ['+2348031234567'],
  })
  assert.equal(b?.website?.domain, 'adastyles.ng')
  assert.deepEqual(b?.socials, ['https://www.facebook.com/123', 'https://www.facebook.com/ada'])
  assert.deepEqual(b?.emails, ['hi@adastyles.ng'])
})

test('closed, nameless and doubtful places are dropped', () => {
  assert.equal(norm({ operating_status: 'permanently_closed' }), undefined)
  assert.equal(norm({ names: null }), undefined)
  assert.equal(norm({ confidence: 0.1 }), undefined)
  assert.ok(norm({ confidence: null }), 'no score is not a low score')
})

test('shared shop sites and country listings are not a business website', () => {
  for (const u of ['selar.co/ada', 'tripadvisor.co.uk/x', 'jiji.ng/shop/1', 'https://airbnb.com.cy/rooms/1']) {
    assert.equal(parseWebsite(u)?.isAggregator, true, u)
  }
  for (const u of ['ada.bumpa.shop', 'adastyles.ng', 'mybooking.ng', 'ada.myshopify.com']) {
    assert.equal(parseWebsite(u)?.isAggregator, false, u)
  }
})

test('OSM social handles become addresses', () => {
  const b = normalizeElement({ type: 'node', id: 1, tags: { name: 'A', 'contact:instagram': '@ada.ng', facebook: 'https://facebook.com/ada' } })
  assert.deepEqual(b?.socials, ['https://facebook.com/ada', 'https://www.instagram.com/ada.ng'])
})

test('pasted lines: websites, Instagram handles, names and mistakes', () => {
  const ok = (l: string) => {
    const r = parseImportLine(l)
    assert.ok(!('reason' in r), `${l}: ${'reason' in r ? r.reason : ''}`)
    return r
  }
  assert.equal(ok('ada-styles.ng').name, 'Ada Styles')
  assert.equal(ok('https://adastyles.ng, Ada Styles, Lagos').name, 'Ada Styles, Lagos')
  assert.equal(ok('@ada.styles').website?.url, 'https://instagram.com/ada.styles')
  assert.equal(ok('https://www.instagram.com/ada.styles/?igsh=abc').externalId, ok('@ada.styles').externalId)
  assert.equal(ok('https://adastyles.ng/shop').externalId, ok('www.adastyles.ng').externalId)
  for (const bad of ['hello', 'https://instagram.com/', 'https://jiji.ng/abc', 'javascript:alert(1)']) {
    assert.ok('reason' in parseImportLine(bad), bad)
  }
})
