(() => {
  "use strict";
  if (window.__bdExtraLiveEventsReady) return;
  window.__bdExtraLiveEventsReady = true;

  const API = "https://rpihduffjazxxgzaalvd.supabase.co";
  const KEY = "sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQXW";
  const EXTRA = ["earthquake", "matrix-rain", "gravity", "community-boss"];
  const LABELS = {"earthquake":"earthquake","matrix-rain":"matrix rain","gravity":"gravity","community-boss":"community boss"};
  const AUTH_KEY = "sb-rpihduffjazxxgzaalvd-auth-token";
  let currentEvent = {events:[]};
  let matrixCanvas = null, matrixFrame = 0, matrixLast = 0, matrixDrops = [];
  let gravityFrame = 0, gravityLast = 0, gravityItems = [], gravityTilt = {x:0,y:0};
  let gravityHud = null, bossHud = null, bossTimer = 0, bossBusy = false;
  let orientationHandler = null;

  const getModes = event => new Set(Array.isArray(event?.events) ? event.events : (event?.mode && event.mode !== "off" ? [event.mode] : []));
  const getSession = () => { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || "null"); } catch (_) { return null; } };
  const headers = () => ({apikey:KEY, Authorization:"Bearer "+KEY});
  const clamp = (n,min,max) => Math.max(min,Math.min(max,n));

  async function fetchEvent() {
    const response = await fetch(API+"/rest/v1/site_settings?setting_key=eq.site_event&select=setting_value&limit=1",{headers:headers(),cache:"no-store"});
    if (!response.ok) throw new Error("Could not load live events ("+response.status+").");
    const rows = await response.json();
    if (!rows.length) return {events:[]};
    try { return typeof rows[0].setting_value === "string" ? JSON.parse(rows[0].setting_value) : rows[0].setting_value; }
    catch (_) { return {events:[]}; }
  }

  function apply(event) {
    currentEvent = event && typeof event === "object" ? event : {events:[]};
    if (typeof window.bdApplySiteEvent === "function") window.bdApplySiteEvent(currentEvent);
    const modes = getModes(currentEvent);
    document.documentElement.classList.toggle("bd-earthquake",modes.has("earthquake"));
    document.body.classList.toggle("bd-earthquake",modes.has("earthquake"));
    syncMatrix(modes.has("matrix-rain"));
    syncGravity(modes.has("gravity"));
    syncBoss(modes.has("community-boss"));
    updateAdminButtons(modes);
  }

  async function refresh() {
    try { apply(await fetchEvent()); }
    catch (error) { console.warn("[Bingus Dingus] Live event sync:",error); }
  }

  async function saveMode(mode, enabled) {
    const buttons = ["Earthquake","MatrixRain","CommunityBoss","Gravity"].flatMap(name=>["start"+name+"Event","stop"+name+"Event"]);
    buttons.forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=true;});
    const status = document.getElementById("eventStatus");
    try {
      const session = getSession();
      if (!session?.access_token) throw new Error("Log in as admin again to control live events.");
      const latest = await fetchEvent();
      const modes = getModes(latest);
      if (enabled) modes.add(mode); else modes.delete(mode);
      if (mode === "community-boss" && enabled) {
        const reset = await fetch(API+"/rest/v1/rpc/reset_community_boss",{method:"POST",headers:{...headers(),Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:"{}"});
        if (!reset.ok) {
          const message = await reset.text();
          throw new Error(message || "Could not reset the boss. Run the live-events SQL migration first.");
        }
      }
      const next = {...latest,events:[...modes]};
      const response = await fetch(API+"/rest/v1/site_settings?on_conflict=setting_key",{method:"POST",headers:{...headers(),Authorization:"Bearer "+session.access_token,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({setting_key:"site_event",setting_value:JSON.stringify(next),updated_at:new Date().toISOString()})});
      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Could not save event ("+response.status+").");
      }
      apply(next);
      if (status) status.textContent = modes.size ? "Active events: "+[...modes].map(x=>LABELS[x]||x).join(" + ")+ "." : "No event is running.";
    } catch (error) {
      if (status) status.textContent = error.message || "Could not update the event.";
    } finally { buttons.forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=false;}); }
  }

  function updateAdminButtons(modes) {
    for (const [mode,name] of [["earthquake","Earthquake"],["matrix-rain","MatrixRain"],["community-boss","CommunityBoss"],["gravity","Gravity"]]) {
      const start=document.getElementById("start"+name+"Event"), stop=document.getElementById("stop"+name+"Event");
      if(start) start.disabled=modes.has(mode);
      if(stop) stop.disabled=!modes.has(mode);
    }
  }

  function syncMatrix(enabled) {
    if (!enabled) {
      if (matrixFrame) cancelAnimationFrame(matrixFrame);
      matrixFrame=0; if(matrixCanvas?._bdCleanup)matrixCanvas._bdCleanup(); matrixCanvas?.remove(); matrixCanvas=null; matrixDrops=[];
      return;
    }
    if (matrixCanvas) return;
    const canvas=document.createElement("canvas");
    canvas.id="matrixRainCanvas";canvas.setAttribute("aria-hidden","true");
    document.documentElement.append(canvas);matrixCanvas=canvas;
    const ctx=canvas.getContext("2d",{alpha:true});
    let width=0,height=0,font=17;
    const resize=()=>{
      width=innerWidth;height=innerHeight;
      canvas.width=Math.max(1,Math.floor(width*(devicePixelRatio||1)));
      canvas.height=Math.max(1,Math.floor(height*(devicePixelRatio||1)));
      ctx.setTransform(devicePixelRatio||1,0,0,devicePixelRatio||1,0,0);
      matrixDrops=Array.from({length:Math.ceil(width/font)},()=>Math.random()*-height/font);
    };
    resize();window.addEventListener("resize",resize,{passive:true});
    canvas._bdResize=resize;
    const chars="アカサタナハマヤラワ012345789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const draw=now=>{
      if(!matrixCanvas)return;
      matrixFrame=requestAnimationFrame(draw);
      if(document.hidden||now-matrixLast<48)return;
      matrixLast=now;
      ctx.fillStyle="rgba(0,0,0,.045)";ctx.fillRect(0,0,width,height);
      ctx.font=font+"px monospace";ctx.fillStyle="rgba(85,255,145,.72)";
      for(let i=0;i<matrixDrops.length;i++){
        const y=matrixDrops[i]*font;
        ctx.fillText(chars[Math.floor(Math.random()*chars.length)],i*font,y);
        if(y>height&&Math.random()>.975)matrixDrops[i]=0;
        matrixDrops[i]+=.65+Math.random()*.55;
      }
    };
    matrixFrame=requestAnimationFrame(draw);
    canvas._bdCleanup=()=>window.removeEventListener("resize",resize);
  }

  function syncGravity(enabled) {
    if (!enabled) { stopGravity(); return; }
    if (gravityFrame) return;
    document.documentElement.classList.add("bd-gravity-active");
    gravityHud=document.createElement("div");
    gravityHud.id="gravityControl";
    gravityHud.innerHTML='<span>Gravity active</span><button type="button" id="gravityTiltToggle">Enable phone tilt</button><span id="gravityTiltStatus" role="status">Falling downward</span>';
    document.body.append(gravityHud);
    document.getElementById("gravityTiltToggle").addEventListener("click",enableTilt);
    const selector="button,input,select,textarea,h1,h2,h3,p,a,img,label,.discord-card,.audio-player,.content-tabs,.post,.poll-card,.stuff-file-card";
    const candidates=[...document.querySelectorAll(selector)].filter(el=>{
      if(el.closest("#gravityControl,#communityBossHud,#maintenanceGate,#bdEnterGate,#matrixRainCanvas"))return false;
      const style=getComputedStyle(el),rect=el.getBoundingClientRect();
      return style.display!=="none"&&style.visibility!=="hidden"&&rect.width>1&&rect.height>1;
    });
    gravityItems=candidates.filter(el=>{
      if(el.matches(".discord-card,.audio-player,.content-tabs,.post,.poll-card,.stuff-file-card")&&el.querySelector("button,input,select,textarea,h1,h2,h3,p,a,img,label"))return false;
      return true;
    }).map(el=>{
      const rect=el.getBoundingClientRect();
      return {el,x:0,y:0,vx:0,vy:0,w:rect.width,h:rect.height,angle:0,oldTranslate:el.style.translate,oldRotate:el.style.rotate};
    });
    gravityLast=0;
    const tick=now=>{
      if(!gravityItems.length||!document.documentElement.classList.contains("bd-gravity-active")){gravityFrame=0;return;}
      gravityFrame=requestAnimationFrame(tick);
      if(document.hidden)return;
      const dt=gravityLast?Math.min(.04,(now-gravityLast)/1000):.016;
      gravityLast=now;
      const ax=gravityTilt.x*980, ay=780+gravityTilt.y*980;
      for(const item of gravityItems){
        item.vx+=ax*dt;item.vy+=ay*dt;
        item.x+=item.vx*dt;item.y+=item.vy*dt;
        const maxX=Math.max(0,innerWidth-item.w),maxY=Math.max(0,innerHeight-item.h);
        if(item.x<0){item.x=0;item.vx=Math.abs(item.vx)*.28;}
        else if(item.x>maxX){item.x=maxX;item.vx=-Math.abs(item.vx)*.28;}
        if(item.y<0){item.y=0;item.vy=Math.abs(item.vy)*.25;}
        else if(item.y>maxY){item.y=maxY;item.vy=-Math.abs(item.vy)*.12;item.vx*=.985;if(Math.abs(item.vy)<24)item.vy=0;}
        item.angle=clamp(item.vx*.012,-16,16);
        item.el.style.translate=item.x.toFixed(1)+"px "+item.y.toFixed(1)+"px";
        item.el.style.rotate=item.angle.toFixed(1)+"deg";
      }
    };
    gravityFrame=requestAnimationFrame(tick);
  }

  async function enableTilt() {
    const status=document.getElementById("gravityTiltStatus");
    const button=document.getElementById("gravityTiltToggle");
    try {
      if (typeof DeviceOrientationEvent === "undefined") throw new Error("This device has no orientation sensor. Gravity will keep falling downward.");
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        const permission=await DeviceOrientationEvent.requestPermission();
        if (permission!=="granted") throw new Error("Motion permission was not granted.");
      }
      if (!orientationHandler) {
        orientationHandler=event=>{
          if (event.gamma==null||event.beta==null)return;
          let x=clamp(Math.sin(event.gamma*Math.PI/180),-1,1);
          let y=clamp(Math.sin(event.beta*Math.PI/180),-1,1);
          const angle=((screen.orientation?.angle ?? window.orientation ?? 0)%360+360)%360;
          if(angle===90){const old=x;x=y;y=-old;}
          else if(angle===180){x=-x;y=-y;}
          else if(angle===270){const old=x;x=-y;y=old;}
          gravityTilt={x,y};
        };
        window.addEventListener("deviceorientation",orientationHandler,true);
      }
      if(status)status.textContent="Phone tilt enabled";
      if(button)button.textContent="Tilt enabled";
    } catch(error) {
      if(status)status.textContent=error.message||"Could not enable phone tilt.";
    }
  }

  function stopGravity() {
    if(gravityFrame)cancelAnimationFrame(gravityFrame);
    gravityFrame=0;gravityLast=0;
    if(orientationHandler)window.removeEventListener("deviceorientation",orientationHandler,true);
    orientationHandler=null;gravityTilt={x:0,y:0};
    gravityItems.forEach(item=>{item.el.style.translate=item.oldTranslate;item.el.style.rotate=item.oldRotate;});
    gravityItems=[];gravityHud?.remove();gravityHud=null;
    document.documentElement.classList.remove("bd-gravity-active");
  }

  function syncBoss(enabled) {
    if(!enabled) {
      if(bossTimer)clearInterval(bossTimer);
      bossTimer=0;bossHud?.remove();bossHud=null;return;
    }
    if(!bossHud) {
      bossHud=document.createElement("section");bossHud.id="communityBossHud";bossHud.setAttribute("aria-label","Community boss event");
      bossHud.innerHTML='<div class="bd-boss-top"><strong>Community boss</strong><span id="bdBossHealthText">Loading health...</span></div><div class="bd-boss-health"><span id="bdBossHealthFill"></span></div><div class="bd-boss-actions"><span id="bdBossMessage" role="status">Everyone hit it together.</span><button id="bdBossHit" type="button">Hit boss</button></div>';
      document.body.append(bossHud);
      document.getElementById("bdBossHit").addEventListener("click",damageBoss);
      refreshBoss();bossTimer=setInterval(refreshBoss,12000);
    }
  }

  async function refreshBoss() {
    const text=document.getElementById("bdBossHealthText"),fill=document.getElementById("bdBossHealthFill"),hit=document.getElementById("bdBossHit"),message=document.getElementById("bdBossMessage");
    if(!text||!fill||!hit)return;
    try {
      const response=await fetch(API+"/rest/v1/community_boss_state?id=eq.1&select=hp,max_hp,defeated_at",{headers:headers(),cache:"no-store"});
      if(!response.ok)throw new Error("Run supabase/live-events-boss.sql in Supabase SQL Editor.");
      const rows=await response.json();if(!rows.length)throw new Error("Boss state is missing. Run the live-events SQL migration.");
      const boss=rows[0],percent=clamp((boss.hp/boss.max_hp)*100,0,100);
      text.textContent=boss.hp.toLocaleString()+" / "+boss.max_hp.toLocaleString()+" HP";
      fill.style.width=percent+"%";hit.disabled=boss.hp<=0;
      message.textContent=boss.hp<=0?"Boss defeated!": "Everyone hit it together.";
    } catch(error) { text.textContent="Setup needed";message.textContent=error.message;hit.disabled=true; }
  }

  async function damageBoss() {
    const hit=document.getElementById("bdBossHit"),message=document.getElementById("bdBossMessage");
    if(!hit||bossBusy)return;
    bossBusy=true;hit.disabled=true;
    try {
      const response=await fetch(API+"/rest/v1/rpc/damage_community_boss",{method:"POST",headers:{...headers(),"Content-Type":"application/json"},body:"{}"});
      if(!response.ok)throw new Error("Run supabase/live-events-boss.sql in Supabase SQL Editor.");
      const rows=await response.json();
      if(Array.isArray(rows)&&rows[0]) {
        const text=document.getElementById("bdBossHealthText"),fill=document.getElementById("bdBossHealthFill");
        const boss=rows[0];text.textContent=boss.hp.toLocaleString()+" / "+boss.max_hp.toLocaleString()+" HP";
        fill.style.width=clamp((boss.hp/boss.max_hp)*100,0,100)+"%";
        message.textContent=boss.hp<=0?"Boss defeated!":"Nice hit. Keep going.";
        hit.disabled=boss.hp<=0;
      } else await refreshBoss();
    } catch(error) { if(message)message.textContent=error.message; }
    finally { bossBusy=false;if(hit&&document.body.contains(hit)&&!hit.disabled)hit.disabled=false; }
  }

  document.addEventListener("DOMContentLoaded",()=>{
    for(const [mode,name] of [["earthquake","Earthquake"],["matrix-rain","MatrixRain"],["community-boss","CommunityBoss"],["gravity","Gravity"]]) {
      document.getElementById("start"+name+"Event")?.addEventListener("click",()=>saveMode(mode,true));
      document.getElementById("stop"+name+"Event")?.addEventListener("click",()=>saveMode(mode,false));
    }
    refresh();
    const logList=document.getElementById("activityLogList"),logButton=document.getElementById("refreshActivityLogBtn");
    async function loadActivityLog(){
      if(!logList)return;logList.textContent="Loading activity...";
      const session=getSession();if(!session?.access_token){logList.textContent="Sign in as an admin to view the activity log.";return;}
      try{
        const res=await fetch(API+"/rest/v1/admin_activity_log?select=id,action,entity,entity_id,details,created_at&order=created_at.desc&limit=40",{headers:{apikey:KEY,Authorization:"Bearer "+session.access_token},cache:"no-store"});
        if(!res.ok){const msg=await res.text();throw new Error(res.status===404||res.status===400?"Run supabase/site-hardening-and-tools.sql in Supabase SQL Editor.":msg.slice(0,180));}
        const rows=await res.json();logList.innerHTML="";
        if(!rows.length){logList.textContent="No admin activity recorded yet.";return;}
        rows.forEach(row=>{const line=document.createElement("div");line.className="tool-row";const detail=row.details?.title||row.details?.setting_key||row.entity_id||"";line.textContent=(row.action||"action")+" · "+(row.entity||"site")+" · "+detail+" · "+new Date(row.created_at).toLocaleString();logList.append(line);});
      }catch(error){logList.textContent="Activity log unavailable: "+error.message;}
    }
    logButton?.addEventListener("click",loadActivityLog);loadActivityLog();
    setInterval(()=>{refresh();if(!document.getElementById("adminArea")?.classList.contains("hidden"))loadActivityLog();},15000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  });
})();