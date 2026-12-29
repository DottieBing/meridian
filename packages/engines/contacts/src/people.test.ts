import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SURE, asPersonName, extractPeople, greeting, kindOf } from './people'

const page = (body: string, path = '/about', biz = 'Ada Styles') =>
  extractPeople(`<html><body>${body}</body></html>`, `https://site.example${path}`, biz)
const brief = (body: string, path?: string, biz?: string) => page(body, path, biz).map((p) => `${p.name} | ${p.role} | ${p.kind}`)

test('team cards, in the ways websites write them', () => {
  assert.deepEqual(brief('<div><h3>Ada Obi</h3><p>Founder &amp; CEO</p></div><div><h3>Tunde Bello</h3><p>Head Chef</p></div>'), [
    'Ada Obi | Founder & CEO | owner', 'Tunde Bello | Head Chef | manager',
  ])
  assert.deepEqual(brief('<li>Managing Director: Engr. Musa Ibrahim</li>'), ['Engr. Musa Ibrahim | Managing Director | boss'])
  assert.deepEqual(brief('<p><strong>Ada Obi</strong><span>Owner</span></p>'), ['Ada Obi | Owner | owner'])
  assert.deepEqual(brief('<p>CHINEDU OKAFOR - C.E.O</p>'), ['Chinedu Okafor | C.E.O | boss'])
})

test('sentences', () => {
  assert.deepEqual(brief('<p>Ada Styles was founded in 2016 by Ada Obi and Tunde Bello in a small flat.</p>').sort(), [
    'Ada Obi | Founder | owner', 'Tunde Bello | Founder | owner',
  ])
  assert.deepEqual(brief('<p>Hi, I\u2019m Ada, the founder of Ada Styles.</p>'), ['Ada | Founder | owner'])
  assert.deepEqual(brief('<p>Our founder, <b>Dr. Ngozi Eze</b>, trained in Enugu.</p>'), ['Dr. Ngozi Eze | Founder | owner'])
})

test('structured data', () => {
  const ld = '<script type="application/ld+json">{"@type":"LocalBusiness","name":"Ada Styles","founder":{"@type":"Person","name":"Ada Obi"}}</script>'
  const [p] = page(ld, '/')
  assert.equal(p?.name, 'Ada Obi')
  assert.ok((p?.confidence ?? 0) >= SURE)
})

test('customers, other companies and people who left are not the owner', () => {
  for (const html of [
    '<div class="testimonials"><p>Great work!</p><h4>John Smith</h4><p>CEO</p></div>',
    '<blockquote>Lovely. John Smith, founder of Acme</blockquote>',
    '<p>We love John Smith, founder of Acme Foods, who visited us.</p>',
    '<p>John Smith is the former CEO.</p>',
    '<p>He meets in New York with John Smith, owner of the Hilton chain.</p>',
    '<p>Our late founder, John Smith, would be proud.</p>',
    '<h3>John Smith</h3><p>Assistant Manager</p>',
    '<h3>John Smith</h3><p>Vice President</p>',
    '<p>John Smith, MD treats patients on Mondays.</p>',
  ]) assert.deepEqual(brief(html), [], html)
})

test('ordinary website text is not a person', () => {
  for (const html of [
    '<h2>Our Team</h2><p>Founder</p>', '<h2>Read More</h2><p>Managing Director</p>', '<h2>Ada Styles</h2><p>Owner</p>',
    '<h2>Meet The Founder</h2><p>We are a family business.</p>', '<p>Founded by passion and driven by quality.</p>',
    '<h3>Lagos Nigeria</h3><p>Director</p>', '<p>Contact the owner today.</p>', '<h3>Paralimni Cyprus</h3><p>Owner Login</p>',
    '<a>Guest Area</a><a>Villa Owners</a>', '<h3>Mary Jones</h3><p>See Owner Profile</p>', '<p>Looking for a CEO, Director or Partner?</p>',
  ]) assert.deepEqual(brief(html), [], html)
})

test('doubtful mentions are kept but marked, never used as fact', () => {
  const sure = (body: string, path?: string) => page(body, path).map((p) => p.confidence >= SURE)
  assert.deepEqual(sure('<h3>Ada Obi</h3><p>CEO</p>', '/'), [false], 'a card on the front page could be a customer')
  assert.deepEqual(sure('<p>The hotel was established in 1902 by Henry Carr.</p>'), [false], 'a founder from 1902 does not read email')
  assert.deepEqual(sure('<h3>Ada Obi</h3><p>CEO</p>', '/about-us'), [true])
})

test('greetings', () => {
  const g = (name: string) => greeting({ name }, 'Ada Styles')
  assert.equal(g('Ada Obi'), 'Hi Ada,')
  assert.equal(g('Dr. Ngozi Eze'), 'Hello Dr. Eze,')
  assert.equal(g('J. Tunde Bello'), 'Hi Tunde,')
  assert.equal(greeting(null, 'Ada Styles'), 'Hi Ada Styles team,')
})

test('names and roles', () => {
  assert.equal(asPersonName('OKAFOR Chinedu'), 'Chinedu Okafor', 'a surname in capitals written first')
  assert.equal(asPersonName('Ludwig van der Berg'), 'Ludwig van der Berg')
  assert.equal(asPersonName('Book Now'), null)
  assert.equal(kindOf('Product Owner'), null)
  assert.equal(kindOf('Co-Founder'), 'owner')
})
