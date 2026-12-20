self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const old=await caches.open('v1');
 for(const r of await old.keys()) if(r.url.startsWith(self.registration.scope)) await old.delete(r);
 await self.clients.claim();
})()));
