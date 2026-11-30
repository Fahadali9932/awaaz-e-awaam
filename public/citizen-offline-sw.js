// Citizen navigation fallback only. No CacheStorage, no cached complaint data, no auth/API interception.
const OFFLINE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>Offline | Awaaz-e-Awam</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f7f6f3;color:#141414;font-family:system-ui,sans-serif}main{min-height:100svh;display:flex;flex-direction:column;max-width:1120px;margin:auto;padding:28px 24px}header{font-size:20px;font-weight:800;border-bottom:1px solid #d9d5d1;padding-bottom:20px}section{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;max-width:680px;width:100%;margin:auto;padding:56px 0}h1{font-size:clamp(2rem,5vw,3.4rem);line-height:1.1;margin:20px 0 0;letter-spacing:-.04em}p{color:#625d58;font-size:17px;line-height:1.6;max-width:480px;margin:16px 0 30px}a{display:inline-block;background:#681822;color:white;text-decoration:none;padding:14px 24px;border-radius:999px;font-weight:600}a:focus-visible{outline:2px solid #681822;outline-offset:4px}footer{border-top:1px solid #d9d5d1;padding-top:20px;color:#625d58;font-size:12px}svg{color:#681822}</style></head>
<body><main><header>Awaaz-e-Awam</header><section><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m3 3 18 18M8.5 8.5a9 9 0 0 1 11 1.5M5 12a11 11 0 0 1 2.5-2M9 16a4 4 0 0 1 5-1M12 20h.01"/></svg><h1>You’re offline.</h1><p>Check your internet connection and try again.</p><a href="">Try again</a></section><footer>No connection</footer></main></body></html>`;
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== self.location.origin || request.headers.has('Authorization') || /^\/(department|admin|api|auth|rest|functions|storage)(\/|$)/i.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(OFFLINE_HTML, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" },
  })));
});
