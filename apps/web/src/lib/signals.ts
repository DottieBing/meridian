const LABELS: Record<string, string> = {
  'security.tls.invalid_certificate': 'Security warning',
  'security.https.not_used': 'Shows "Not secure"',
  'security.mixed_content': 'Partly unprotected',
  'seo.noindex': 'Hidden from Google',
  'seo.robots_txt.blocks_all': 'Blocks search engines',
  'seo.title.missing': 'No name on Google',
  'seo.meta_description.missing': 'No Google summary',
  'seo.h1.missing': 'No main heading',
  'seo.sitemap.missing': 'No page list for Google',
  'seo.title.duplicate': 'Pages share a name',
  'ux.viewport.missing': 'Not set up for phones',
  'a11y.images.alt_missing': 'Pictures not described',
  'a11y.zoom_disabled': "Can't zoom in",
  'a11y.lang.missing': 'Language not set',
  'performance.compression.missing': 'Pages not packed small',
  'performance.html.large': 'Very long page',
  'performance.ttfb.slow': 'Slow to respond',
  'performance.redirect_chain': 'Extra stops to load',
  'tech.php.end_of_life': 'Outdated software',
  'tech.jquery.old_version': 'Old building block',
  'tech.bootstrap.unmaintained': 'Old design kit',
  'tech.angularjs.unmaintained': 'Retired tool',
  'tech.flash.content': 'Uses dead Flash',
  'tech.analytics.universal_only': 'Visitor counter off',
  'tech.consent.not_detected': 'No cookie notice seen',
  'mobile.layout.not_responsive': 'Shrunken on phones',
  'mobile.overflow.horizontal': 'Slides sideways on phone',
  'mobile.layout_shift.high': 'Page jumps while loading',
  'mobile.resources.failed': 'Missing parts',
  'mobile.js.errors': 'Hidden errors',
  'performance.page_weight.heavy': 'Heavy to open',
}

export const signalLabel = (code: string): string =>
  LABELS[code] ?? code.split('.').slice(-2).join(' ').replace(/_/g, ' ')

export const SEVERE_SIGNALS = new Set([
  'security.tls.invalid_certificate',
  'security.https.not_used',
  'seo.noindex',
  'seo.robots_txt.blocks_all',
  'ux.viewport.missing',
  'mobile.layout.not_responsive',
])

const CATEGORIES: Record<string, string> = {
  performance: 'Speed',
  seo: 'Found on Google',
  ux: 'Phone experience',
  accessibility: 'Easy for everyone',
  technical: 'Upkeep',
  security: 'Safety',
  ecommerce: 'Online shop',
  content: 'Content',
}

export const categoryLabel = (category: string): string => CATEGORIES[category] ?? category
