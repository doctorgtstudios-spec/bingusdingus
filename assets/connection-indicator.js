(() => {
  "use strict";
  const API="https://rpihduffjazxxgzaalvd.supabase.co";
  const KEY="sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQXW";
  const root=document.getElementById("bdConnectionIndicator");
  if(!root)return;
  const nodes=Object.fromEntries(["supabase","photon"].map(name=>[name,root.querySelector('[data-connection="'+name+'"]')]));
  function set(name,state,label){
    const node=nodes[name];if(!node)return;
    node.dataset.state=state;
    const value=node.querySelector("b");if(value)value.textContent=label;
  }
  async function checkSupabase(){
    if(document.hidden)return;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),7000);
    try{
      const response=await fetch(API+"/rest/v1/site_settings?select=setting_key&limit=1",{headers:{apikey:KEY,Accept:"application/json"},cache:"no-store",signal:controller.signal});
      if(!response.ok)throw new Error("HTTP "+response.status);
      set("supabase","online","Online");
    }catch(_){set("supabase","offline","Offline");}
    finally{clearTimeout(timeout);}
  }
  function photonStatus(connected){
    if(connected===true)set("photon","online","Connected");
    else if(connected===false)set("photon","offline","Unavailable");
    else set("photon","idle","Idle");
  }
  window.addEventListener("bd-photon-status",event=>photonStatus(event.detail?.connected));
  photonStatus(window.__bdPhotonConnected);
  checkSupabase();
  let timer=setInterval(checkSupabase,30000);
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden)checkSupabase();
  });
})();