const OFFLINE_CACHE="bd-offline-v1";
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(OFFLINE_CACHE).then(cache=>cache.add("/offline.html")).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("bd-offline-")&&key!==OFFLINE_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET"||request.mode!=="navigate")return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  event.respondWith(fetch(request).catch(async()=>{
    const cache=await caches.open(OFFLINE_CACHE);
    return (await cache.match("/offline.html"))||new Response("You are offline.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});
  }));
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
