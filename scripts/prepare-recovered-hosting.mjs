// Build-only preparation for the existing Cloudflare Worker. Never deploys.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { loadEnv } from 'vite';
import { PUBLIC_INDEXABLE_PATHS, PUBLIC_PAGE_DESCRIPTIONS, getWebsiteStructuredData, getRouteTitle } from '../src/services/releaseSeo.ts';
import { PRIMARY_SITE_ORIGIN } from '../src/services/siteOrigin.ts';
import { renderHomepageSnapshot } from './render-homepage-snapshot.mjs';

const dist = resolve('dist');
const primarySiteOrigin = PRIMARY_SITE_ORIGIN;
const hostingTarget = process.env.HOSTING_TARGET || 'pages';
assert.ok(['pages', 'worker'].includes(hostingTarget), 'HOSTING_TARGET must be pages or worker');
const workerNoIndex = hostingTarget === 'worker' || Boolean(process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'main');
const index = await readFile(join(dist, 'index.html'), 'utf8');
assert.match(index, /<title>Awaaz-e-Awam<\/title>/);
assert.match(index, /<meta\s+name="robots"\s+content="index,follow"\s*\/?\s*>/i);
const env = loadEnv('production', process.cwd(), 'VITE_');
const origin = new URL(env.VITE_SUPABASE_URL || '');
assert.equal(origin.protocol, 'https:');
assert.equal(origin.hostname, 'jvbulmmdwovtgaxojxhn.supabase.co', 'Only the approved academic backend may be used');
assert.equal(origin.pathname, '/');
assert.ok(!origin.username && !origin.password && !origin.port && !origin.search && !origin.hash, 'Unexpected backend origin');
const inline = [...index.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m => !/\bsrc\s*=/.test(m[1]));
assert.equal(inline.length, 1, 'Review unexpected inline scripts before release');
assert.match(inline[0][2], /awaaz_dept_theme_mode/, 'Only the recovered theme bootstrap is expected inline');
const themeHash = createHash('sha256').update(inline[0][2]).digest('base64');
const turnstile = (env.VITE_CITIZEN_COOKIE_SESSIONS==='true' && Boolean(env.VITE_CITIZEN_TURNSTILE_SITE_KEY))||(env.VITE_STAFF_COOKIE_SESSIONS==='true'&&Boolean(env.VITE_STAFF_TURNSTILE_SITE_KEY));
const csp = [
  "default-src 'self'",
  "script-src 'self' 'sha256-" + themeHash + "'"+(turnstile?' https://challenges.cloudflare.com':''),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' " + origin.origin + " wss://" + origin.host+(turnstile?' https://challenges.cloudflare.com':''),
  "media-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  turnstile?'frame-src https://challenges.cloudflare.com':"frame-src 'none'",
  "form-action 'self'",
].join('; ');
const headers = [
  '/*',
  '  Content-Security-Policy: ' + csp,
  '  X-Content-Type-Options: nosniff',
  '  Strict-Transport-Security: max-age=31536000',
  '  X-Frame-Options: DENY',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  Permissions-Policy: camera=(self), geolocation=(self), microphone=(), display-capture=()',
  '  Cross-Origin-Opener-Policy: same-origin-allow-popups',
  ...(workerNoIndex ? ['  X-Robots-Tag: noindex, nofollow, noarchive'] : []),
  '',
  '/admin',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/admin/*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/department',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/department/*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/dashboard*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/login*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/register*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/reset-password*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/submit*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/track*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/account*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/write-complaint*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Cache-Control: no-store',
  '  ! Referrer-Policy',
  '  Referrer-Policy: no-referrer',
  '',
  '/offline*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '',
  // HTML is revalidated on navigation/retry; only content-hashed assets are immutable.
  ...['/', '/index.html', ...PUBLIC_INDEXABLE_PATHS.filter(path => path !== '/').flatMap(path => [path, path + '.html'])].flatMap(path => [path, '  Cache-Control: no-cache, must-revalidate', '']),
  '/assets/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
  '/citizen-offline-sw.js',
  '  Cache-Control: no-cache',
  '',
  '/sw.js',
  '  Cache-Control: no-cache',
  '',
].join('\n');
await writeFile(join(dist, '_headers'), headers);
await writeFile(join(dist, 'robots.txt'), [
  'User-agent: *',
  ...(workerNoIndex
    ? ['Disallow: /']
    : [
        'Allow: /',
        'Disallow: /admin/',
        'Disallow: /department/',
        'Disallow: /dashboard',
        'Disallow: /account',
        'Disallow: /login',
        'Disallow: /register',
        'Disallow: /reset-password',
        'Disallow: /submit',
        'Disallow: /write-complaint',
        'Disallow: /offline',
        'Disallow: /track',
        `Sitemap: ${primarySiteOrigin}/sitemap.xml`,
      ]),
  '',
].join('\n'));
// Static canonical metadata is visible even before JavaScript executes.
// Existing public routes receive their own HTML shell; no additional routes are created.
const homeSnapshot = workerNoIndex ? null : await renderHomepageSnapshot(dist);
const escapeAttribute = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
for (const path of PUBLIC_INDEXABLE_PATHS) {
  const canonical = primarySiteOrigin + path;
  const description = escapeAttribute(PUBLIC_PAGE_DESCRIPTIONS[path]);
  let page = index
    .replace(/<title>[^<]*<\/title>/, '<title>' + getRouteTitle(path) + '</title>')
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, '<meta name="description" content="' + description + '" />')
    .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/i, '<meta property="og:description" content="' + description + '" />')
    .replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/i, '<meta name="twitter:description" content="' + description + '" />')
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/i, '<link rel="canonical" href="' + canonical + '" />')
    .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/i, '<meta property="og:url" content="' + canonical + '" />');
  if (workerNoIndex) page = page.replace('content="index,follow"', 'content="noindex,nofollow,noarchive"');
  if (path === '/' && !workerNoIndex) {
    assert.ok(homeSnapshot);
    assert.ok(page.includes('<div id="root"></div>'), 'Unexpected application root');
    page = page.replace('<div id="root"></div>', () => '<div id="root">' + homeSnapshot + '</div>');
    const schema = JSON.stringify(getWebsiteStructuredData(primarySiteOrigin)).replaceAll('<', '\\u003c');
    page = page.replace('</head>', '<script id="awaaz-website-schema" type="application/ld+json">' + schema + '</script>\n</head>');
  }
  assert.ok(page.includes('rel="canonical" href="' + canonical + '"'));
  assert.ok(page.includes('name="description" content="' + description + '"'));
  assert.equal(page.includes('id="awaaz-website-schema"'), path === '/' && !workerNoIndex);
  assert.ok(page.includes('content="' + (workerNoIndex ? 'noindex,nofollow,noarchive' : 'index,follow') + '"'));
  await writeFile(join(dist, path === '/' ? 'index.html' : path.slice(1) + '.html'), page);
}
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  (workerNoIndex ? '' : PUBLIC_INDEXABLE_PATHS.map(path => '  <url><loc>' + primarySiteOrigin + path + '</loc></url>').join('\n')) + '\n</urlset>\n';
await writeFile(join(dist, 'sitemap.xml'), sitemap);
for (const path of PUBLIC_INDEXABLE_PATHS) {
  assert.equal(sitemap.includes('<loc>' + primarySiteOrigin + path + '</loc>'), !workerNoIndex);
}
const config = JSON.parse(await readFile('wrangler.jsonc', 'utf8'));
assert.equal(config.name, 'awaaz-e-awam');
assert.equal(config.assets.directory, './dist');
assert.equal(config.assets.not_found_handling, 'single-page-application');
await rm(join(dist, '.vite'), { recursive: true, force: true });
let count = 0;
async function check(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await check(file);
    else {
      assert.ok(entry.isFile(), 'Unexpected non-file build output');
      assert.ok((await stat(file)).size <= 25 * 1024 * 1024, 'Static asset exceeds 25 MiB: ' + file);
      assert.ok(!/(^|\/)(\.env(?:\.|$)|\.git(?:\/|$))/.test(file), 'Private configuration must not be published');
      count++;
    }
  }
}
await check(dist);
assert.ok(count <= 20000);
console.log('Recovered hosting package verified: ' + count + ' files. No deployment performed.');
