import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readHits, searchProvider, ukRegister, type Business, type Hit } from './owner-search'
import { SURE } from './people'

const biz: Business = { name: 'Ada Styles', city: 'Lagos', countryCode: 'NG', domain: 'adastyles.ng' }
const li = (title: string, content = ''): Hit => ({ title, content, url: 'https://ng.linkedin.com/in/someone' })
const brief = (hits: Hit[], b = biz) => readHits(hits, b).map((p) => `${p.name} | ${p.role} | ${p.confidence >= SURE ? 'sure' : 'check'}`)

test('LinkedIn results', () => {
  assert.deepEqual(brief([li('Ada Obi - Founder - Ada Styles | LinkedIn', 'Lagos, Nigeria. 500+ connections')]), ['Ada Obi | Founder | sure'])
  assert.deepEqual(brief([li('Ada Obi - Founder & CEO at Ada Styles | LinkedIn')]), ['Ada Obi | Founder & CEO | check'], 'no place: could be another Ada Styles')
  assert.deepEqual(brief([li('Ada Obi | LinkedIn', 'Creative Director at Ada Styles \u00b7 Location: Lagos \u00b7 300 connections')]), ['Ada Obi | Creative Director | sure'])
})

test('Instagram, X and TikTok profiles', () => {
  const ig = { title: 'Ada Obi (@ada.obi) \u2022 Instagram photos and videos', content: 'CEO @adastyles. Lagos. Mum of two.', url: 'https://www.instagram.com/ada.obi/' }
  assert.deepEqual(brief([ig]), ['Ada Obi | CEO | sure'])
  const own = { title: 'Ada Styles (@adastyles) \u2022 Instagram', content: 'Bespoke wear in Lagos. Founder: Ada Obi. DM to order', url: 'https://www.instagram.com/adastyles/' }
  assert.deepEqual(brief([own]), ['Ada Obi | Founder | check'])
})

test('two sites that agree are believed', () => {
  assert.deepEqual(
    brief([
      { title: 'Ada Styles - Facebook', content: 'Ada Styles, Lagos. Owned by Ada Obi.', url: 'https://www.facebook.com/adastyles' },
      { title: 'Meet the woman behind Ada Styles', content: 'Ada Styles was founded by Ada Obi in Lagos in 2016.', url: 'https://news.example/ada' },
    ]),
    ['Ada Obi | Owner | sure'],
  )
})

test('people who are not the owner of this business', () => {
  for (const h of [
    li('John Smith - Founder - Bella Foods | LinkedIn', 'Lagos'),
    li('John Smith - Former CEO - Ada Styles | LinkedIn', 'Lagos'),
    li('John Smith - Assistant to the CEO - Ada Styles | LinkedIn', 'Lagos'),
    li('John Smith - Tailor - Ada Styles | LinkedIn', 'Lagos'),
    li('John Smith - Owner at Bella Foods, buyer at Ada Styles | LinkedIn', 'Lagos'),
    li('John Smith | LinkedIn', 'Founder at Bella Foods. Shopping at Ada Styles in Lagos.'),
    { title: 'John Smith (@john)', content: 'Founder of Bella Foods. Wearing Ada Styles today', url: 'https://x.com/john' },
    { title: 'Best dressed in Lagos', content: 'John Smith, founder of Bella Foods, wore Ada Styles to the party.', url: 'https://news.example/x' },
    { title: '10 founders to watch', content: 'Ada Styles is hiring a CEO in Lagos.', url: 'https://jobs.example/x' },
  ]) assert.deepEqual(brief([h]), [], h.title)
})

test('a one-word name needs more proof', () => {
  const nova = { ...biz, name: 'Nova', domain: null }
  assert.deepEqual(brief([li('John Smith - Founder - Nova | LinkedIn', 'Lagos, Nigeria')], nova), ['John Smith | Founder | check'])
})

test('no key means no search, and the key goes where the service expects it', async () => {
  assert.equal(searchProvider({}), null)
  assert.equal(ukRegister({}), null)
  const calls: { url: string; init: RequestInit }[] = []
  const real = globalThis.fetch
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(JSON.stringify({ results: [{ title: 't', url: 'u', content: 'c', score: 1 }] }))
  }) as typeof fetch
  try {
    const hits = await searchProvider({ TAVILY_API_KEY: ' k ' })!.search('q', ['x.com'])
    assert.deepEqual(hits, [{ title: 't', url: 'u', content: 'c' }])
    assert.equal(calls[0]?.url, 'https://api.tavily.com/search')
    assert.equal((calls[0]?.init.headers as Record<string, string>)['Authorization'], 'Bearer k')
    assert.deepEqual(JSON.parse(String(calls[0]?.init.body)).include_domains, ['x.com'])
  } finally {
    globalThis.fetch = real
  }
})

test('UK register: the right company only, and only people still in charge', async () => {
  const real = globalThis.fetch
  const company = (n: string, title: string, postal_code: string, company_status = 'active') => ({ company_number: n, title, company_status, address: { postal_code } })
  let companies = [company('1', 'ADA STYLES LTD', 'N1 1AA'), company('2', 'ADA STYLES LIMITED', 'M1 1AA'), company('3', 'ADA STYLES HAIR LTD', 'N1 1AA')]
  globalThis.fetch = (async (url: string) =>
    new Response(JSON.stringify(url.includes('/officers')
      ? { items: [
          { name: 'OBI, Ada Mary', officer_role: 'director' }, { name: 'SMITH, John', officer_role: 'director', resigned_on: '2020-01-01' },
          { name: 'JONES, Mary', officer_role: 'secretary' }, { name: 'BIG HOLDINGS LTD', officer_role: 'corporate-director' },
        ] }
      : { items: companies }))) as typeof fetch
  try {
    const find = ukRegister({ COMPANIES_HOUSE_API_KEY: 'k' })!
    const uk = { ...biz, countryCode: 'GB', city: 'London' }
    assert.deepEqual((await find({ ...uk, postcode: 'n11aa' })).map((p) => `${p.name} ${p.role} ${p.confidence}`), ['Ada Obi Director 88'])
    assert.deepEqual(await find(uk), [], 'two companies with this name and no address to tell them apart')
    companies = companies.slice(1)
    assert.equal((await find(uk))[0]?.confidence, 70, 'the only one with this name: likely, but check')
  } finally {
    globalThis.fetch = real
  }
})
