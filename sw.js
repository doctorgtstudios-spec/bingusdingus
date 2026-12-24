const OFFLINE_CACHE="bd-offline-v1";
const STATIC_CACHE="bd-static-v2";
self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(OFFLINE_CACHE);
    // Seed a fallback first so a transient deploy/network error cannot fail SW installation.
    const fallback="<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Offline | Bingus Dingus</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:#101010;color:#f4f4f4;font:16px Arial,sans-serif;text-align:center}main{max-width:440px}h1{font-size:clamp(30px,7vw,44px)}p{color:#999;line-height:1.6}</style><main><h1>You are offline</h1><p>Bingus Dingus could not connect. Check your internet connection and try again.</p></main></html>";
    await cache.put("/offline.html",new Response(fallback,{headers:{"Content-Type":"text/html; charset=utf-8"}}));
    try{
      const response=await fetch("/offline.html",{cache:"reload"});
      if(response.ok)await cache.put("/offline.html",response);
    }catch(_){}
    await self.skipWaiting();
  })());
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>(key.startsWith("bd-offline-")&&key!==OFFLINE_CACHE)||(key.startsWith("bd-static-")&&key!==STATIC_CACHE)).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(request.mode==="navigate"){
    event.respondWith(fetch(request).catch(async()=>{
      const cache=await caches.open(OFFLINE_CACHE);
      return (await cache.match("/offline.html"))||new Response("You are offline.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});
    }));
    return;
  }
  // Versioned first-party JS/CSS bundles are immutable between releases.
  // Cache-first makes repeat visits faster; each new filename naturally refreshes it.
  if(url.pathname.startsWith("/assets/")&&/\.(?:js|css)$/i.test(url.pathname)&&(url.searchParams.has("v")||/\.\d{8}(?:-[a-z0-9-]+)?\.(?:js|css)$/i.test(url.pathname))){
    event.respondWith((async()=>{
      const cache=await caches.open(STATIC_CACHE);
      const cached=await cache.match(request);
      if(cached)return cached;
      const response=await fetch(request);
      if(response.ok&&response.type==="basic")await cache.put(request,response.clone());
      return response;
    })().catch(async()=>{
      const cached=await caches.match(request);
      return cached||new Response("This resource is unavailable offline.",{status:503});
    }));
  }
});
self.addEventListener("push",event=>{
  let data={};
  try{data=event.data?event.data.json():{};}catch(_){data={body:event.data?event.data.text():"A new announcement was posted."};}
  const title=String(data.title||"New announcement").slice(0,100);
  const options={
    body:String(data.body||"A new announcement was posted.").slice(0,180),
    icon:"/cat-icon.svg",
    badge:"/cat-icon.svg",
    tag:String(data.tag||"bingus-announcement"),
    renotify:false,
    data:{url:data.url||"/"}
  };
  event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||"/",self.location.origin).href;
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if(new URL(client.url).origin===self.location.origin){client.navigate(target);return client.focus();}}
    return clients.openWindow(target);
  }));
});
