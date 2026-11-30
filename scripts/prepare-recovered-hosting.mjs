// Build-only preparation for the existing Cloudflare Worker. Never deploys.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { loadEnv } from 'vite';

const dist = resolve('dist');
const index = await readFile(join(dist, 'index.html'), 'utf8');
assert.match(index, /<title>Awaaz-e-Awam<\/title>/);
assert.match(index, /<meta\s+name="robots"\s+content="noindex,nofollow,noarchive"\s*\/?\s*>/i);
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
const csp = [
  "default-src 'self'",
  "script-src 'self' 'sha256-" + themeHash + "'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' " + origin.origin + " wss://" + origin.host,
  "media-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "form-action 'self'",
].join('; ');
const headers = [
  '/*',
  '  X-Robots-Tag: noindex, nofollow, noarchive',
  '  Content-Security-Policy: ' + csp,
  '  X-Content-Type-Options: nosniff',
  '  X-Frame-Options: DENY',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  Permissions-Policy: camera=(self), geolocation=(self), microphone=(), display-capture=()',
  '  Cross-Origin-Opener-Policy: same-origin-allow-popups',
  '',
  '/sw.js',
  '  Cache-Control: no-cache',
  '',
].join('\n');
await writeFile(join(dist, '_headers'), headers);
await writeFile(join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
const config = JSON.parse(await readFile('wrangler.jsonc', 'utf8'));
assert.equal(config.name, 'awaaz-e-awam');
assert.equal(config.assets.directory, './dist');
assert.equal(config.assets.not_found_handling, 'single-page-application');
let count = 0;
async function check(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await check(file);
    else {
      assert.ok(entry.isFile(), 'Unexpected non-file build output');
      assert.ok((await stat(file)).size <= 25 * 1024 * 1024, 'Static asset exceeds 25 MiB: ' + file);
      assert.ok(!/(^|\/)(\.env(?:\.|$)|\.git(?:\/|$))/.test(file), 'Private configuration must not be published');
      assert.ok(entry.name !== '_redirects', 'Native Workers SPA routing must not have redundant redirects');
      count++;
    }
  }
}
await check(dist);
assert.ok(count <= 20000);
console.log('Recovered hosting package verified: ' + count + ' files. No deployment performed.');
