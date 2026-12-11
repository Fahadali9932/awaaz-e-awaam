// Department worker: static assets only. Never cache HTML, sessions or API data.
const SHELL_CACHE_NAME='awaaz-dept-static-v58c';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('awaaz-dept-shell-')||k.startsWith('awaaz-dept-static-')&&k!==SHELL_CACHE_NAME).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const {request}=event,url=new URL(request.url);
 if(url.origin!==self.location.origin||request.method!=='GET'||request.headers.has('Authorization')||/^\/(api|auth|rest|functions|storage)\//.test(url.pathname))return;
 if(request.mode==='navigate'&&/^\/department(?:\/|$)/.test(url.pathname)){
  // Never serve an obsolete authentication application from CacheStorage.
  event.respondWith(fetch(request,{cache:'no-store'}).catch(()=>new Response('<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Department portal offline</title><body><main><h1>Connection required</h1><p>Reconnect to the internet and reload this page to use the staff portal.</p></main></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'}})));
  return;
 }
 if(!/^\/assets\/[A-Za-z0-9_.-]+\.(?:js|css|woff2|svg|png|webp)$/.test(url.pathname)||url.search)return;
 event.respondWith((async()=>{
  const cache=await caches.open(SHELL_CACHE_NAME),existing=await cache.match(request);if(existing)return existing;
  const res=await fetch(request);
  if(res.ok&&res.status===200&&!/no-store|private/i.test(res.headers.get('Cache-Control')??''))await cache.put(request,res.clone());
  return res;
 })());
});
