import assert from 'node:assert/strict'
import { test } from 'node:test'
import { load } from 'cheerio'
import { runRules } from './audit'
import { RULES } from './rules'
import type { AuditContext, AuditFiles, AuditPage } from './types'
import { detectTechnologies } from './tech/detect'
import { scoreFindings } from './scores'
import { completeness, contactability } from './lead-scores'
import { isPrivateHost, unusableReading } from './browser/guards'
import { BROWSER_RULES, runBrowserRules } from './browser/rules'
import type { BrowserMeasurement } from './browser/measure'
import { detectPlaceholder } from './placeholder'
import { CATALOGUE, PRIORITY_ORDER } from './catalogue'
import { buildBusinessReport, type BusinessReportInput } from './business-report'

test('the business-facing report never leaks internal-only data', () => {
  const SECRET = 'INTERNAL-SECRET-DO-NOT-LEAK'
  const base: BusinessReportInput = {
    business: { name: 'Test Hotel', city: 'Paphos', niche: 'accommodation' },
    website: { domain: 'test-hotel.example' },
    isParked: false,
    parkedDetail: null,
    scores: {
      method: 'website-score/2',
      health: 40,
      band: 'poor',
      categories: { security: { score: 50, points: 20, findings: 1, weighted: 24 } },
      points: [{ code: 'secret.excluded.finding', category: 'security', points: 20 }],
    },
    mobileScores: null,
    includeMobile: true,
    findings: [
      {
        id: '1', code: 'security.https.not_used', title: SECRET, severity: 'high', isObjective: true,
        affectedUrl: 'http://test-hotel.example/',
        evidence: { sourceUrl: 'http://test-hotel.example/', kind: 'measurement', storagePath: SECRET },
      },
      // a judgement call is left out by default
      {
        id: '2', code: 'tech.consent.not_detected', title: SECRET, severity: 'low', isObjective: false,
        affectedUrl: null, evidence: { sourceUrl: null, kind: 'measurement' },
      },
    ],
    overrides: {},
    brand: {
      orgName: 'Acme Audits', contactLine: 'you@acme.example', logoPath: 'WORKSPACE-ID-SECRET.png',
      brandMode: 'auto', showMeridianCredit: true,
    },
  }
  // A careless caller attaches internal-only data to the input object
  const input = Object.assign({}, base, {
    contactability: 92, completeness: 88, internalNotes: SECRET, leadStatus: 'contacted', outreachHistory: [SECRET],
  }) as BusinessReportInput

  const out = buildBusinessReport(input)
  const json = JSON.stringify(out)

  assert.ok(!json.includes(SECRET), 'an internal value leaked into the business report')
  assert.ok(!json.includes('WORKSPACE-ID-SECRET'), 'the internal logo file name must not appear')
  assert.ok(!json.includes('secret.excluded.finding'), 'scoring details for findings must not appear')
  assert.equal(out.brand?.hasLogo, true)
  for (const key of ['contactability', 'completeness', 'internalNotes', 'leadStatus', 'outreachHistory']) {
    assert.ok(!(key in out), `${key} must never appear on the business report`)
  }
  assert.equal(out.findings.length, 1, 'the judgement finding should be excluded by the default rule')
  assert.equal(out.findings[0]?.code, 'security.https.not_used')
  assert.equal((out.findings[0] as unknown as Record<string, unknown>)['confidence'], undefined)
  assert.deepEqual(out.scores?.categories, { security: 50 })
})

test('a parked-domain report carries no findings or scores', () => {
  const out = buildBusinessReport({
    business: { name: 'Parked Hotel', city: null, niche: null },
    website: { domain: 'parked.example' },
    isParked: true,
    parkedDetail: 'The page says the domain is parked or for sale.',
    scores: null,
    mobileScores: null,
    includeMobile: true,
    findings: [
      {
        id: '1', code: 'security.https.not_used', title: 'x', severity: 'high', isObjective: true,
        affectedUrl: null, evidence: { sourceUrl: null, kind: 'measurement' },
      },
    ],
    overrides: {},
    brand: null,
  })
  assert.equal(out.isParked, true)
  assert.deepEqual(out.findings, [])
  assert.equal(out.scores, null)
})

const GOOD_HEADERS = {
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-encoding': 'gzip',
}

const FILES_OK: AuditFiles = {
  robots: { status: 200, body: 'User-agent: *\nAllow: /', url: 'https://example.cy/robots.txt' },
  sitemap: { found: true, url: 'https://example.cy/sitemap.xml', checked: [], inconclusive: false },
}

function page(html: string, o: Partial<AuditPage> = {}): AuditPage {
  return {
    snapshotId: 's1',
    requestedUrl: 'https://example.cy/',
    url: 'https://example.cy/',
    status: 200,
    bytes: 20_000,
    truncated: false,
    headers: GOOD_HEADERS,
    redirects: [],
    ttfbMs: 300,
    contentHash: 'h',
    storagePath: 'x',
    capturedAt: new Date(),
    html,
    $: load(html),
    ...o,
  }
}

function ctx(home: AuditPage, files: AuditFiles = FILES_OK, others: AuditPage[] = []): AuditContext {
  const pages = [home, ...others]
  return { siteUrl: home.requestedUrl, home, pages, files, tech: detectTechnologies(pages) }
}

const fired = new Set<string>()
function codesOf(c: AuditContext): Set<string> {
  const { findings, errors } = runRules(c)
  assert.deepEqual(errors, [], 'rules must not throw')
  const codes = new Set(findings.map((f) => f.code))
  for (const code of codes) fired.add(code)
  return codes
}
function expectFires(c: AuditContext, expected: string[]): void {
  const codes = codesOf(c)
  for (const code of expected) assert.ok(codes.has(code), `expected ${code}, got: ${[...codes].join(', ') || 'nothing'}`)
}

const CLEAN = `<!doctype html><html lang="en"><head><title>Example Hotel</title>
<meta name="description" content="A small hotel by the sea."><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="canonical" href="https://example.cy/"><meta property="og:title" content="Example Hotel">
<meta property="og:image" content="https://example.cy/a.jpg"><script type="application/ld+json">{"@type":"Hotel"}</script>
</head><body><h1>Welcome</h1><img src="a.jpg" alt="A room"></body></html>`

test('a clean page produces no findings', () => {
  const codes = codesOf(ctx(page(CLEAN)))
  assert.deepEqual([...codes], [])
})

test('a broken HTTPS page triggers the HTML rules', () => {
  const scripts = Array.from({ length: 5 }, (_, i) => `<script src="/s${i}.js"></script>`).join('')
  const imgs = Array.from({ length: 6 }, (_, i) => `<img src="http://cdn.example.com/${i}.jpg">`).join('')
  const html = `<html><head><meta name="robots" content="noindex, follow">${scripts}</head><body>${imgs}</body></html>`
  expectFires(ctx(page(html, { headers: {} })), [
    'seo.title.missing',
    'seo.meta_description.missing',
    'seo.h1.missing',
    'seo.noindex',
    'seo.canonical.missing',
    'seo.open_graph.missing',
    'seo.structured_data.missing',
    'ux.viewport.missing',
    'a11y.lang.missing',
    'a11y.images.alt_missing',
    'security.mixed_content',
    'security.headers.missing_basic',
    'performance.compression.missing',
    'performance.render_blocking_scripts',
  ])
})

test('plain HTTP is flagged', () => {
  const p = page(CLEAN, { url: 'http://example.cy/', requestedUrl: 'http://example.cy/' })
  expectFires(ctx(p), ['security.https.not_used'])
})

test('redirect chains, large HTML and slow first byte are flagged', () => {
  const hops = [
    { url: 'http://example.cy/', status: 301 },
    { url: 'https://example.cy/', status: 301 },
    { url: 'https://www.example.cy/', status: 302 },
  ]
  expectFires(ctx(page(CLEAN, { redirects: hops, bytes: 600_000, ttfbMs: 5000 })), [
    'performance.redirect_chain',
    'performance.html.large',
    'performance.ttfb.slow',
  ])
})

test('disabled zoom is flagged', () => {
  const html = CLEAN.replace('width=device-width, initial-scale=1', 'width=device-width, user-scalable=no')
  expectFires(ctx(page(html)), ['a11y.zoom_disabled'])
})

test('duplicate titles across pages are flagged', () => {
  const home = page(CLEAN)
  const other = page(CLEAN, { snapshotId: 's2', url: 'https://example.cy/about', requestedUrl: 'https://example.cy/about' })
  expectFires(ctx(home, FILES_OK, [other]), ['seo.title.duplicate'])
})

test('robots.txt that blocks everything is flagged', () => {
  const files: AuditFiles = {
    ...FILES_OK,
    robots: { status: 200, body: 'User-agent: *\nDisallow: /', url: 'https://example.cy/robots.txt' },
  }
  expectFires(ctx(page(CLEAN), files), ['seo.robots_txt.blocks_all'])
})

test('a missing sitemap is flagged, but not when the check was inconclusive', () => {
  const missing: AuditFiles = {
    ...FILES_OK,
    sitemap: { found: false, url: null, checked: [{ url: 'https://example.cy/sitemap.xml', status: 404 }], inconclusive: false },
  }
  expectFires(ctx(page(CLEAN), missing), ['seo.sitemap.missing'])
  const unsure: AuditFiles = { ...missing, sitemap: { ...missing.sitemap, inconclusive: true } }
  assert.ok(!codesOf(ctx(page(CLEAN), unsure)).has('seo.sitemap.missing'))
})

test('technology rules fire on legacy technology', () => {
  const html = `<html lang="en"><head><title>T</title>
<script src="/js/jquery-1.12.4.min.js"></script>
<link rel="stylesheet" href="/css/bootstrap-3.3.7.min.css">
<script src="https://cdnjs.cloudflare.com/ajax/libs/angular.js/1.8.2/angular.min.js"></script>
<script>ga('create','UA-1234567-1','auto')</script></head>
<body><object data="intro.swf"></object><script src="https://connect.facebook.net/en_US/fbevents.js"></script></body></html>`
  expectFires(ctx(page(html, { headers: { ...GOOD_HEADERS, 'x-powered-by': 'PHP/7.4.33' } })), [
    'tech.php.end_of_life',
    'tech.jquery.old_version',
    'tech.bootstrap.unmaintained',
    'tech.angularjs.unmaintained',
    'tech.flash.content',
    'tech.analytics.universal_only',
    'tech.consent.not_detected',
  ])
})

test('current libraries with a consent tool trigger no technology findings', () => {
  const html = `<html lang="en"><head><title>T</title>
<script src="/js/jquery-3.7.1.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/js/bootstrap.bundle.min.js"></script>
<script src="https://consent.cookiebot.com/uc.js"></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC1234567"></script></head><body></body></html>`
  const codes = codesOf(ctx(page(html, { headers: { ...GOOD_HEADERS, 'x-powered-by': 'PHP/8.3.1' } })))
  assert.deepEqual([...codes].filter((c) => c.startsWith('tech.')), [])
})

test('scores are documented arithmetic on the findings', () => {
  assert.equal(scoreFindings([]).health, 100)
  const s = scoreFindings([
    { code: 'a', category: 'security', severity: 'high', isObjective: true }, // 20
    { code: 'b', category: 'seo', severity: 'medium', isObjective: false }, // 5
    { code: 'c', category: 'seo', severity: 'low', isObjective: true }, // 4
  ])
  assert.equal(s.categories['security']?.score, 80)
  assert.equal(s.categories['security']?.weighted, 24)
  assert.equal(s.categories['seo']?.points, 9)
  assert.equal(s.categories['seo']?.score, 91)
  // 100 - (20 * 1.2 + 9 * 1.2) = 65.2
  assert.equal(s.health, 65)
  assert.equal(s.band, 'weak')
})

test('lead scores are documented arithmetic', () => {
  assert.equal(contactability([]), 0)
  assert.equal(contactability(['email', 'phone']), 65)
  assert.equal(contactability(['email', 'phone', 'contact_form', 'social', 'address']), 100)
  assert.equal(contactability(['unknown']), 0)

  const full = {
    industry: true, niche: true, city: true, hasWebsite: true, auditOk: true,
    auditPages: 5, techCount: 4, contactScanDone: true, hasContact: true,
  }
  assert.equal(completeness(full).score, 100)

  const unaudited = completeness({ ...full, auditOk: false, auditPages: 0, techCount: 0 })
  assert.equal(unaudited.score, 55) // 5+5+5+15+10+15 earned of 100
  assert.ok(unaudited.missing.includes('Website audit'))

  const noSite = completeness({ ...full, hasWebsite: false, auditOk: false, auditPages: 0, techCount: 0 })
  assert.equal(noSite.score, 73) // 40 earned of the 55 points that apply
})

test('the browser never gets pointed at private addresses', () => {
  for (const h of ['localhost', '127.0.0.1', '10.1.2.3', '192.168.1.5', '172.16.0.1', '172.31.255.255', '169.254.169.254', '[::1]', 'printer.local', '0.0.0.0']) {
    assert.equal(isPrivateHost(h), true, h)
  }
  for (const h of ['example.com', '172.32.0.1', '8.8.8.8', 'www.adams.com.cy']) {
    assert.equal(isPrivateHost(h), false, h)
  }
})

const HEALTHY_MOBILE: BrowserMeasurement = {
  url: 'https://example.cy/', finalUrl: 'https://example.cy/', status: 200, loaded: true, contentLoaded: true,
  viewport: { width: 390, height: 664 }, layoutWidth: 390, lcpMs: 2000, cls: 0,
  domContentLoadedMs: 800, loadMs: 1500, requests: 30, transferBytes: 1_200_000,
  failedRequests: [], consoleErrors: [], pageErrors: [],
  overflow: { pixels: 0, scrollable: true, offenders: [] },
  textChars: 2000, textSample: 'Welcome to our hotel', screenshotPath: null, durationMs: 5000,
}

test('a healthy mobile measurement produces no browser findings', () => {
  assert.deepEqual(runBrowserRules(HEALTHY_MOBILE, { screenshotRel: null }).findings, [])
})

test('browser rules fire on a broken mobile page and ignore third-party failures', () => {
  const broken: BrowserMeasurement = {
    ...HEALTHY_MOBILE,
    cls: 0.3,
    transferBytes: 12_000_000,
    overflow: { pixels: 120, scrollable: true, offenders: [{ el: 'img.hero', right: 510, width: 500 }] },
    layoutWidth: 980,
    failedRequests: [
      { url: 'https://example.cy/css/a.css', reason: 'HTTP 404' },
      { url: 'https://www.google.com/recaptcha/x', reason: 'HTTP 401' },
    ],
    consoleErrors: ['Uncaught TypeError'],
  }
  const { findings, errors } = runBrowserRules(broken, { screenshotRel: 'screenshots/x.jpg' })
  assert.deepEqual(errors, [])
  const codes = findings.map((f) => f.code)
  for (const id of BROWSER_RULES.map((r) => r.id)) assert.ok(codes.includes(id), `expected ${id}`)
  assert.ok(findings.find((f) => f.code === 'mobile.resources.failed')?.title.startsWith('1 file'))
  assert.equal(findings.find((f) => f.code === 'mobile.overflow.horizontal')?.evidence.kind, 'screenshot')
  // An unscrollable page (hidden overflow) is not flagged
  const hidden = { ...broken, overflow: { pixels: 120, scrollable: false, offenders: [] } }
  assert.ok(!runBrowserRules(hidden, { screenshotRel: null }).findings.some((f) => f.code === 'mobile.overflow.horizontal'))
})

test('access-denied and empty pages are not treated as the site', () => {
  const base = { textChars: 2000, textSample: 'Welcome to our hotel', requests: 30, transferBytes: 1_200_000 }
  assert.equal(unusableReading(base), null)
  assert.equal(unusableReading({ ...base, textChars: 18, textSample: 'Access Denied', requests: 3, transferBytes: 4000 }), 'blocked')
  assert.equal(unusableReading({ ...base, textChars: 120, textSample: 'Just a moment... Checking your browser', requests: 6 }), 'blocked')
  assert.equal(unusableReading({ ...base, textChars: 5, textSample: '', requests: 3, transferBytes: 9000 }), 'empty_page')
  // a tiny but real page (example.com has about 130 characters) is fine
  assert.equal(unusableReading({ textChars: 130, textSample: 'Example Domain', requests: 2, transferBytes: 2000 }), null)
  // a long page that merely mentions "forbidden" is fine
  assert.equal(unusableReading({ ...base, textChars: 5000, textSample: 'Parking is forbidden after 10pm' }), null)
})

test('pages that are not real websites are recognised, and real pages are left alone', () => {
  const kind = (html: string) => detectPlaceholder(html, html.length)?.kind ?? null
  assert.equal(kind('<!DOCTYPE html><html><head><script>window.onload=function(){window.location.href="/lander"}</script></head></html>'), 'parked')
  assert.equal(kind('<html><head><title>Vias Hotel</title></head><frameset rows="100%,*"><frame src="https://delcoso.com/domains/viashotel.com" /></frameset></html>'), 'parked')
  assert.equal(kind('<html><head><title>IIS Windows Server</title></head><body><img src="iisstart.png"></body></html>'), 'server_default')
  assert.equal(kind('<html><head><title>Welcome to nginx!</title></head><body><h1>Welcome to nginx!</h1></body></html>'), 'server_default')
  assert.equal(kind('<html><head><title>Coming soon</title></head><body><h1>Coming soon</h1></body></html>'), 'coming_soon')
  assert.equal(kind('<html><body><h1>This domain is for sale</h1></body></html>'), 'parked')
  assert.equal(kind('<html><head><script>location.href="/en/"</script></head></html>'), 'redirect_stub')
  const gtmShell =
    '<html><head><title>Elya Beach Suites</title></head><body><noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-ABC123" height="0" width="0" style="display:none"></iframe></noscript><div id="root"></div></body></html>'
  assert.equal(kind(gtmShell), null)
  // real pages
  assert.equal(kind('<html><head><title>Hotel</title></head><body><h1>Hotel Aphrodite</h1><p>Book your stay.</p></body></html>'), null)
  const property = `<html><head><title>Cyprus Property</title></head><body>${'<p>Apartment for sale in Paphos, sea views.</p>'.repeat(200)}</body></html>`
  assert.equal(kind(property), null)
})

test('a script-rendered page is flagged once and not judged on its empty shell', () => {
  const shell = `<!doctype html><html lang="en"><head><title>Hotel</title><meta name="viewport" content="width=device-width, initial-scale=1"><base href="/"><script>${'/* app bundle */'.repeat(120)}</script></head><body><app-root></app-root></body></html>`
  const codes = codesOf(ctx(page(shell), FILES_OK, [page(shell)]))
  assert.ok(codes.has('seo.script_rendered.content'))
  for (const c of ['seo.h1.missing', 'seo.title.duplicate', 'seo.structured_data.missing', 'seo.canonical.missing']) {
    assert.ok(!codes.has(c), `${c} should be skipped on a script-rendered page`)
  }
})

test('the catalogue never states a specific cost, saving or percentage, and every priority is valid', () => {
  const NUMBER_CLAIM = /\$|£|€|\d+%|\d+\s*(?:dollars|naira|euros|pounds)\b/i
  for (const [code, entry] of Object.entries(CATALOGUE)) {
    assert.ok(!NUMBER_CLAIM.test(entry.whyItMatters), `${code}: whyItMatters states a specific figure`)
    assert.ok(!NUMBER_CLAIM.test(entry.observed), `${code}: observed states a specific figure`)
    assert.ok(PRIORITY_ORDER.includes(entry.priority), `${code}: invalid priority`)
  }
})

test('every finding has a plain-language entry, and every entry matches a real finding', () => {
  const real = new Set([...RULES.map((r) => r.id), ...BROWSER_RULES.map((r) => r.id), 'security.tls.invalid_certificate'])
  assert.deepEqual([...real].filter((c) => !(c in CATALOGUE)), [], 'findings with no plain-language entry')
  assert.deepEqual(Object.keys(CATALOGUE).filter((c) => !real.has(c)), [], 'entries that match no finding')
})

test('the plain-language text has no jargon', () => {
  const JARGON =
    /\b(html|css|javascript|jquery|php|h1|meta|canonical|viewport|headers?|schema|robots\.txt|alt (text|attribute)|cdn|gzip|crawlers?|render|scripts?|stylesheet|markup|framework|https?|server|dom|tag|tags)\b/i
  for (const [code, e] of Object.entries(CATALOGUE)) {
    for (const [field, text] of Object.entries({ observed: e.observed, whyItMatters: e.whyItMatters, pitchLine: e.pitchLine ?? '' })) {
      assert.ok(!JARGON.test(text), `${code}: ${field} uses jargon: "${JARGON.exec(text)?.[0]}"`)
    }
  }
})

test('an excluded finding stays out of the shared report after a re-audit, and the email line never appears in it', () => {
  const report = (id: string) =>
    buildBusinessReport({
      business: { name: 'Test Shop', city: null, niche: null }, website: { domain: 'shop.example' }, isParked: false,
      parkedDetail: null, scores: null, mobileScores: null, includeMobile: false, brand: null,
      findings: ['security.https.not_used', 'seo.noindex'].map((code) => ({
        id: `${id}-${code}`, code, title: code, severity: 'high', isObjective: true, affectedUrl: null,
        evidence: { sourceUrl: null, kind: 'measurement' },
      })),
      overrides: { 'seo.noindex': false },
    })
  for (const audit of ['first', 'second']) {
    assert.deepEqual(report(audit).findings.map((f) => f.code), ['security.https.not_used'])
  }
  assert.ok(!JSON.stringify(report('first')).includes('pitchLine'))
})

test('every rule in the engine was exercised by a fixture', () => {
  const untested = RULES.map((r) => r.id).filter((id) => !fired.has(id))
  assert.deepEqual(untested, [], `rules with no fixture: ${untested.join(', ')}`)
})