const prefix='dayplan-'+self.registration.scope+'-',key=prefix+'v10'
const files=['./','./index.html','./manifest.webmanifest','./180.png','./192.png','./512.png']
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files.map(p=>new Request(new URL(p,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{
const req=e.request
if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return
e.respondWith((async()=>{
const c=await caches.open(key)
try{
const r=await fetch(req)
if(req.mode==='navigate'&&r.ok&&r.url.startsWith(self.registration.scope)&&r.headers.get('content-type')?.includes('text/html')){
try{await c.put('./index.html',r.clone())}catch{}
}
return r
}catch{
return (req.mode==='navigate'?await c.match('./index.html'):await c.match(req))||Response.error()
}
})())
}