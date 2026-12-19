const key='dayplan-'+self.registration.scope+'-v3';
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./','./index.html','./manifest.webmanifest','./180.png','./192.png','./512.png'])).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(fetch(e.request).catch(async()=>await caches.match(e.request)||await caches.match('./index.html')))}
