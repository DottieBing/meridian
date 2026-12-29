export type Priority = 'now' | 'soon' | 'worth_doing'

/**
 * Everything here is read by people who do not build websites: the operator, and the business owner.
 * Write it the way you would say it out loud. The technical wording stays on the finding itself
 * (title, detail, evidence). A test rejects jargon in observed, whyItMatters and pitchLine.
 */
export type CatalogueEntry = {
  observed: string // what is wrong, in one plain sentence
  whyItMatters: string // what it means for visitors. General: never a specific cost or revenue claim
  recommendation: string // what to do about it
  priority: Priority
  /** One sentence that can go into an outreach email as it is. null = true, but too minor to email someone about. */
  pitchLine: string | null
}

/** Codes without an entry fall back to the finding's own title and detail. A test keeps this complete. */
export const CATALOGUE: Record<string, CatalogueEntry> = {
  'security.tls.invalid_certificate': {
    observed: 'Visitors get a security warning instead of the website.',
    whyItMatters: 'The certificate that proves the website is genuine is not valid. Browsers normally stop people with a full-page warning before they can see anything, and many will turn back.',
    recommendation: 'Renew or correct the security certificate. Most hosting companies do this for free.',
    priority: 'now',
    pitchLine: 'When I tried to open your website, the browser showed a security warning before the page.',
  },
  'security.https.not_used': {
    observed: 'Browsers label the website "Not secure".',
    whyItMatters: 'The website does not use the protected connection (the padlock) that people expect. Seeing "Not secure" can make someone think twice before sending a message or paying.',
    recommendation: 'Turn on the padlock (an SSL certificate) and send every visitor to the secure version. Most hosting companies include it for free.',
    priority: 'now',
    pitchLine: 'Your website shows as "Not secure" in the browser, which can put people off before they get in touch.',
  },
  'security.mixed_content': {
    observed: 'Parts of a secure page are loaded in an unprotected way.',
    whyItMatters: 'The page has the padlock, but some of what it loads does not. Browsers can block those parts, so images or features may go missing.',
    recommendation: 'Update the few old links on the page so everything loads securely.',
    priority: 'soon',
    pitchLine: 'Some parts of your website load in an unprotected way, so browsers may hide them from visitors.',
  },
  'security.headers.missing_basic': {
    observed: 'Some standard safety settings are switched off.',
    whyItMatters: 'Websites can tell browsers to block certain common tricks. This one does not use some of those settings. Nothing is visibly broken; it is simply less protected than it could be.',
    recommendation: 'Ask whoever manages the website to switch on the standard browser safety settings.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'ux.viewport.missing': {
    observed: 'The website is not set up for phones.',
    whyItMatters: 'Phones will usually show it as a tiny version of the computer page, so people have to pinch and zoom to read it.',
    recommendation: 'Set the website up so it adjusts to the size of the screen.',
    priority: 'now',
    pitchLine: 'Your website is not set up for phone screens, so people have to pinch and zoom to read it.',
  },
  'mobile.layout.not_responsive': {
    observed: 'On a phone, visitors see a shrunken computer page.',
    whyItMatters: 'The text and buttons come out very small. People have to zoom in to read or tap anything, and it is easy to give up.',
    recommendation: 'Move to a design that rearranges itself to fit a phone.',
    priority: 'now',
    pitchLine: 'I opened your website on a phone-sized screen and it shows a shrunken version of the computer page, so the text is hard to read.',
  },
  'mobile.overflow.horizontal': {
    observed: 'On a phone, the page slides sideways.',
    whyItMatters: 'Something on the page is wider than the phone screen, so people have to drag left and right, and some content can sit out of view.',
    recommendation: 'Find the part that is too wide and make it fit the screen.',
    priority: 'soon',
    pitchLine: 'On a phone, your page slides sideways because something on it is wider than the screen.',
  },
  'performance.page_weight.heavy': {
    observed: 'The page is very heavy to open.',
    whyItMatters: 'It makes visitors download a lot before they can use it. On mobile data that means more waiting and more of their data used up.',
    recommendation: 'Shrink the images and remove extras the page does not need.',
    priority: 'soon',
    pitchLine: 'Your page is quite heavy to open, which can mean a longer wait for people on mobile data.',
  },
  'performance.render_blocking_scripts': {
    observed: 'Visitors may look at a blank screen while background features load.',
    whyItMatters: 'The page loads several behind-the-scenes features before it shows anything.',
    recommendation: 'Show the page first and load the extras afterwards. This is a small job for a developer.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'performance.compression.missing': {
    observed: 'The website sends its pages full size instead of packed small.',
    whyItMatters: 'Most websites shrink pages before sending them, like zipping a file. This one does not, so each page takes longer to arrive than it needs to.',
    recommendation: 'Ask the hosting company to turn on compression. It is usually a simple setting.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'performance.ttfb.slow': {
    observed: 'The website was slow to respond when we opened it.',
    whyItMatters: 'There was a noticeable pause before anything started to arrive. We measured this from one place, so test it again before relying on it.',
    recommendation: 'Check whether the hosting plan is overloaded, or move to a faster host.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'performance.redirect_chain': {
    observed: 'Visitors are passed through extra stops before reaching the page.',
    whyItMatters: 'The address forwards to another address, which forwards again. Each stop adds a little waiting.',
    recommendation: 'Send visitors straight to the final address.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'performance.html.large': {
    observed: 'The page is unusually long behind the scenes.',
    whyItMatters: 'There is a lot for a phone or computer to work through before it can show the page.',
    recommendation: 'Tidy up the page, or split it into smaller pages.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'mobile.layout_shift.high': {
    observed: 'Things jump around while the page is loading.',
    whyItMatters: 'Text and buttons move as images appear, so people can lose their place or tap the wrong thing. We saw this in a single test, so check it again before relying on it.',
    recommendation: 'Reserve space for images and banners so nothing moves when they appear.',
    priority: 'soon',
    pitchLine: 'While your page loads, the text and buttons jump around, which makes it easy to tap the wrong thing.',
  },
  'mobile.resources.failed': {
    observed: 'Some parts of the page did not load.',
    whyItMatters: 'The page asks for files that are missing or broken. That can leave gaps, missing pictures or features that do nothing.',
    recommendation: 'Restore the missing files, or remove the links to them.',
    priority: 'soon',
    pitchLine: 'A few parts of your page did not load when I visited, so something may be missing for your visitors.',
  },
  'mobile.js.errors': {
    observed: 'Something on the page is failing in the background.',
    whyItMatters: 'The browser reported errors while the page opened. Some are harmless, but others can stop a form, menu or button from working.',
    recommendation: 'Test the forms, menus and buttons, then have a developer look at the errors.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'seo.noindex': {
    observed: 'The website is telling Google not to show it.',
    whyItMatters: 'A setting on the page asks search engines to leave it out of their results. People searching for the business may not find this page. It is often left on by accident after a website is built.',
    recommendation: 'If this was not on purpose, switch the setting off and ask Google to look at the page again.',
    priority: 'now',
    pitchLine: 'Your website has a setting that asks Google not to show it in search results, which may have been left on by accident.',
  },
  'seo.robots_txt.blocks_all': {
    observed: 'The website is telling search engines to stay away.',
    whyItMatters: 'A small settings file asks every search engine not to read the website, so Google may show it poorly or not at all.',
    recommendation: 'Check that file and allow search engines in, unless this was done on purpose.',
    priority: 'now',
    pitchLine: 'Your website is asking search engines to stay away, which can make it hard for people to find you on Google.',
  },
  'seo.title.missing': {
    observed: 'A page has no name for Google to show.',
    whyItMatters: 'The page title is the blue headline people click in search results. Without one, Google has to guess what to write.',
    recommendation: 'Give every page a short, clear title that says what it offers.',
    priority: 'now',
    pitchLine: 'One of your pages has no title, so Google has to guess what to show people who search for you.',
  },
  'seo.title.duplicate': {
    observed: 'Several pages have the same name on Google.',
    whyItMatters: 'When pages share a title, people and search engines cannot easily tell which page is which.',
    recommendation: 'Give each page its own title that describes what is on it.',
    priority: 'soon',
    pitchLine: 'Several of your pages share the same title, so they look identical in Google results.',
  },
  'seo.meta_description.missing': {
    observed: 'There is no short summary for Google to show.',
    whyItMatters: 'Under each search result there is usually a line or two describing the page. Without one written for it, Google picks its own text, which may not sell the business well.',
    recommendation: 'Write one or two inviting sentences for each main page.',
    priority: 'soon',
    pitchLine: 'Your page has no summary written for Google, so the text people see under your name in search is left to chance.',
  },
  'seo.h1.missing': {
    observed: 'The page has no clear main heading.',
    whyItMatters: 'A main heading tells visitors and Google straight away what the page is about.',
    recommendation: 'Add one clear heading at the top of each page that says what the business does.',
    priority: 'soon',
    pitchLine: 'Your page has no main heading set, so it is not immediately clear to Google what you offer.',
  },
  'seo.canonical.missing': {
    observed: 'Google is not told which address is the main one.',
    whyItMatters: 'The same page can often be reached through slightly different addresses. Without a hint, Google may treat them as separate pages.',
    recommendation: 'Have a developer mark the main address of each page.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'seo.open_graph.missing': {
    observed: 'Shared links may look plain on WhatsApp and Facebook.',
    whyItMatters: 'The website does not say which picture and text to show when someone shares it, so the preview may have no image or the wrong one.',
    recommendation: 'Choose a picture, title and short description to appear whenever the link is shared.',
    priority: 'worth_doing',
    pitchLine: 'When someone shares your website on WhatsApp or Facebook, there is no picture or description chosen for the preview.',
  },
  'seo.structured_data.missing': {
    observed: 'Google is not given the business details in a form it can read easily.',
    whyItMatters: 'Websites can label things like opening hours, prices and location so search engines understand them. This one does not.',
    recommendation: 'Add labels for the key details: name, address, opening hours, products or services.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'seo.sitemap.missing': {
    observed: 'We found no list of pages for search engines.',
    whyItMatters: 'A sitemap is like a contents page that helps Google find everything. Without it, some pages can take longer to be noticed.',
    recommendation: 'Create a sitemap and submit it to Google. Many website tools do this automatically.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'seo.script_rendered.content': {
    observed: 'The page arrives empty and fills itself in afterwards.',
    whyItMatters: 'Google can usually cope with this, but some other search engines and link previews may only see a blank page.',
    recommendation: 'Have the most important pages arrive with their text already in place.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'a11y.lang.missing': {
    observed: 'The website does not say what language it is in.',
    whyItMatters: 'Tools that read pages aloud or translate them have to guess, and can get it wrong.',
    recommendation: 'Set the language of the website. It is a very small change.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'a11y.images.alt_missing': {
    observed: 'Some pictures have no description.',
    whyItMatters: 'People who cannot see well use tools that read out picture descriptions. Without them, those visitors and Google do not know what the picture shows.',
    recommendation: 'Add a short description to each important picture.',
    priority: 'soon',
    pitchLine: 'Some of your pictures have no description, so Google and visitors with poor eyesight cannot tell what they show.',
  },
  'a11y.zoom_disabled': {
    observed: 'Visitors are stopped from zooming in.',
    whyItMatters: 'Many people enlarge a page to read it comfortably. The website asks phones not to allow that.',
    recommendation: 'Allow zooming again. It is a small settings change.',
    priority: 'soon',
    pitchLine: 'Your website tries to stop people zooming in on their phone, which is hard on anyone who needs bigger text.',
  },
  'tech.php.end_of_life': {
    observed: 'The website runs on software that no longer gets safety updates.',
    whyItMatters: 'Like a phone that has stopped getting updates, newly found weaknesses may not be fixed. The website reports this version itself.',
    recommendation: 'Ask the hosting company to move it to a supported version, and test the website afterwards.',
    priority: 'soon',
    pitchLine: 'Your website reports that it runs on an older version of its software that no longer gets regular safety updates.',
  },
  'tech.jquery.old_version': {
    observed: 'The website uses an old building block with known weaknesses.',
    whyItMatters: 'One of the tools it was built with is out of date. The weaknesses may not affect this website, but it suggests updates have been missed.',
    recommendation: 'Have a developer update it and check that everything still works.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'tech.bootstrap.unmaintained': {
    observed: 'The website is built on an old design kit.',
    whyItMatters: 'The kit behind the layout is no longer looked after by its makers, so it will not get fixes or improvements.',
    recommendation: 'Plan to refresh the design with up-to-date tools.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'tech.angularjs.unmaintained': {
    observed: 'The website is built on a tool that has been retired.',
    whyItMatters: 'Its makers stopped supporting it, so problems found now may not be fixed.',
    recommendation: 'Plan a rebuild on something that is still supported.',
    priority: 'worth_doing',
    pitchLine: null,
  },
  'tech.flash.content': {
    observed: 'Part of the website uses Flash, which no longer works.',
    whyItMatters: 'Modern browsers do not run Flash. Anything made with it shows up as an empty space.',
    recommendation: 'Replace it with a normal video, animation or menu.',
    priority: 'now',
    pitchLine: 'Part of your website was made with Flash, which modern browsers no longer show, so visitors see an empty space there.',
  },
  'tech.analytics.universal_only': {
    observed: 'The visitor counter we found has stopped working.',
    whyItMatters: 'The website uses an old version of Google Analytics that Google has switched off. Unless another tool is in place that we could not see, visits are not being counted.',
    recommendation: 'Set up the current version of Google Analytics, or another visitor counter.',
    priority: 'soon',
    pitchLine: 'The visitor tracking I found on your website is an old version Google has switched off, so you may not be seeing who visits.',
  },
  'tech.consent.not_detected': {
    observed: 'Visitors are tracked, but we saw no cookie notice.',
    whyItMatters: 'Some places, including the EU and UK, generally expect websites to ask before tracking visitors. This is only what we could see on the page, not legal advice.',
    recommendation: 'Check which rules apply to the business, and add a cookie notice if one is needed.',
    priority: 'soon',
    pitchLine: null,
  },
}

export const PRIORITY_LABEL: Record<Priority, string> = {
  now: 'Fix now',
  soon: 'Fix soon',
  worth_doing: 'Worth doing',
}

export const PRIORITY_ORDER: Priority[] = ['now', 'soon', 'worth_doing']

export function catalogueFor(code: string): CatalogueEntry | null {
  return CATALOGUE[code] ?? null
}