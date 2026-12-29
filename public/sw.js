const CACHE='motiva-shell-v2'
const ASSETS=['/motiva.html','/manifest.webmanifest','/icon-192.png','/icon-512.png']
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('motiva-shell-')&&key!==CACHE)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const req=event.request,u=new URL(req.url)
  if(req.method!=='GET'||u.origin!==self.location.origin||(!ASSETS.includes(u.pathname)&&!['/','/workshop'].includes(u.pathname)))return
  // Only static, anonymous assets. Never cache authenticated requests or API responses.
  const key=['/','/workshop'].includes(u.pathname)?'/motiva.html':u.pathname
  event.respondWith((async()=>{
    const c=await caches.open(CACHE)
    try{
      const response=await fetch(req)
      if(response.ok&&!response.redirected&&response.type==='basic')await c.put(key,response.clone())
      return response
    }catch{return await c.match(key)||new Response('Koneksi diperlukan untuk mengambil data Motiva.',{status:503})}
  })())
})
self.addEventListener('push',event=>{
  let d={}
  try{d=event.data.json()}catch{}
  const path=/^\/#reminder\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/i.test(d.url)?d.url:'/'
  event.waitUntil(self.registration.showNotification(d.title||'Motiva',{data:{path},body:d.body||'Periksa jadwal perawatan.',icon:'/icon-192.png',tag:d.tag||'motiva'}))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const path=event.notification.data?.path||'/'
    if(path!=='/')return self.clients.openWindow(path)
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    for(const c of windows)if(new URL(c.url).origin===self.location.origin&&'focus' in c)return c.focus()
    return self.clients.openWindow('/')
  })())
})
