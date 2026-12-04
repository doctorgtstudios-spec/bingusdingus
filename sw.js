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