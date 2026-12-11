(() => {
  "use strict";
  if (window.__bdExtraLiveEventsReady) return;
  window.__bdExtraLiveEventsReady = true;

  const API = "https://rpihduffjazxxgzaalvd.supabase.co";
  const KEY = "sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQXW";
  const EXTRA = ["earthquake", "matrix-rain", "gravity", "community-boss"];
  const LABELS = {"earthquake":"earthquake","matrix-rain":"matrix rain","gravity":"gravity","community-boss":"catcube boss"};
  const AUTH_KEY = "sb-rpihduffjazxxgzaalvd-auth-token";
  let currentEvent = {events:[]};
  let matrixCanvas = null, matrixFrame = 0, matrixLast = 0, matrixDrops = [];
  let gravityFrame = 0, gravityLast = 0, gravityCollisionLast = 0, gravityItems = [], gravityTilt = {x:0,y:0}, gravityWrapped = [];
  let gravityHud = null, bossHud = null, bossTimer = 0, bossBusy = false;
  let orientationHandler = null;
  let bossVoiceClient = null, bossVoiceConnectPromise = null, bossVoiceAttempt = 0;
  let bossMicSource = null, bossMicVoice = null, bossVoiceReady = false, bossMicWatchTimer = 0;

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
    syncBoss(modes.has("community-boss"),currentEvent.bossStartedAt);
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
      if(mode === "community-boss") { if(enabled) next.bossStartedAt=new Date().toISOString(); else delete next.bossStartedAt; }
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
    gravityHud.innerHTML='<strong>Gravity active</strong><button type="button" id="gravityTiltToggle">Enable phone tilt</button><button type="button" id="gravityDragToggle">Admin drag: off</button><span id="gravityTiltStatus" role="status">Falling downward</span>';
    document.body.append(gravityHud);
    document.getElementById("gravityTiltToggle").addEventListener("click",enableTilt);
    gravityWrapped=[];
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const textNodes=[];while(walker.nextNode()){const node=walker.currentNode;if(!node.nodeValue.trim()||node.parentElement.closest("script,style,textarea,input,select,option,button,#gravityControl,#communityBossHud,#bdEnterGate"))continue;textNodes.push(node);}
    let remaining=160;
    textNodes.slice(0,80).forEach(node=>{if(remaining<=0)return;const chars=[...node.nodeValue],take=chars.slice(0,remaining);remaining-=take.length;const frag=document.createDocumentFragment();for(const char of take){if(/\\s/.test(char)){frag.append(document.createTextNode(char));continue;}const span=document.createElement("span");span.className="bd-gravity-char";span.textContent=char;frag.append(span);gravityWrapped.push(span);}if(chars.length>take.length)frag.append(document.createTextNode(chars.slice(take.length).join("")));node.parentNode.replaceChild(frag,node);});
    const selector="button,input,select,textarea,a,img,label,.bd-gravity-char,.discord-card,.audio-player,.content-tabs,.post,.poll-card,.stuff-file-card";
    const candidates=[...document.querySelectorAll(selector)].filter(el=>{
      if(el.closest("#gravityControl,#communityBossHud,#maintenanceGate,#bdEnterGate,#matrixRainCanvas,.audio-player"))return false;
      const style=getComputedStyle(el),rect=el.getBoundingClientRect();
      return style.display!=="none"&&style.visibility!=="hidden"&&rect.width>1&&rect.height>1;
    });
    gravityItems=candidates.filter(el=>{
      if(el.matches(".discord-card,.audio-player,.content-tabs,.post,.poll-card,.stuff-file-card")&&el.querySelector("button,input,select,textarea,h1,h2,h3,p,a,img,label"))return false;
      return true;
    }).slice(0,90).map(el=>{
      const rect=el.getBoundingClientRect();
      return {el,x:0,y:0,vx:0,vy:0,w:rect.width,h:rect.height,baseX:rect.left,baseY:rect.top,angle:0,oldTranslate:el.style.translate,oldRotate:el.style.rotate,drag:false};
    });
    const dragButton=document.getElementById("gravityDragToggle");
    let dragMode=false,dragged=null,lastPointer={x:0,y:0};
    dragButton.addEventListener("click",()=>{
      const session=getSession(),dashboard=document.getElementById("dashboard");
      if(!session?.access_token||!dashboard||dashboard.classList.contains("hidden")){document.getElementById("gravityTiltStatus").textContent="Admin login required to drag elements.";return;}
      dragMode=!dragMode;dragButton.textContent="Admin drag: "+(dragMode?"on":"off");
    });
    const onDown=e=>{if(!dragMode)return;dragged=gravityItems.find(item=>item.el===e.target||item.el.contains(e.target));if(dragged){dragged.drag=true;lastPointer={x:e.clientX,y:e.clientY};e.preventDefault();}};
    const onMove=e=>{if(!dragged)return;dragged.x+=e.clientX-lastPointer.x;dragged.y+=e.clientY-lastPointer.y;lastPointer={x:e.clientX,y:e.clientY};};
    const onUp=()=>{if(dragged)dragged.drag=false;dragged=null;};
    document.addEventListener("pointerdown",onDown,true);document.addEventListener("pointermove",onMove,true);document.addEventListener("pointerup",onUp,true);
    gravityHud._cleanup=()=>{document.removeEventListener("pointerdown",onDown,true);document.removeEventListener("pointermove",onMove,true);document.removeEventListener("pointerup",onUp,true);};
    gravityLast=0;gravityCollisionLast=0;
    const tick=now=>{
      if(!gravityItems.length||!document.documentElement.classList.contains("bd-gravity-active")){gravityFrame=0;return;}
      gravityFrame=requestAnimationFrame(tick);
      if(document.hidden){gravityLast=now;return;}
      if(gravityLast&&now-gravityLast<33)return;
      const dt=gravityLast?Math.min(.05,(now-gravityLast)/1000):.033;
      gravityLast=now;
      const ax=gravityTilt.x*1800, ay=780+gravityTilt.y*1800;
      for(const item of gravityItems){
        if(item.drag)continue;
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
      if(now-gravityCollisionLast>140){
        gravityCollisionLast=now;
        const count=Math.min(gravityItems.length,28);
        for(let a=0;a<count;a++)for(let b=a+1;b<count;b++){
          const one=gravityItems[a],two=gravityItems[b];if(one.drag||two.drag)continue;
          const ox=one.baseX+one.x,oy=one.baseY+one.y,tx=two.baseX+two.x,ty=two.baseY+two.y;
          if(Math.abs(ox-tx)<(one.w+two.w)*.32&&Math.abs(oy-ty)<(one.h+two.h)*.32){
            const impulse=(one.vy-two.vy)*.1;one.vy-=impulse;two.vy+=impulse;
            const side=(one.vx-two.vx)*.08;one.vx-=side;two.vx+=side;
          }
        }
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
          let x=clamp(event.gamma/12,-1,1);
          let y=clamp(event.beta/18,-1,1);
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
    gravityItems=[];gravityHud?._cleanup?.();gravityHud?.remove();gravityHud=null;
    gravityWrapped.forEach(span=>{if(span.parentNode)span.replaceWith(document.createTextNode(span.textContent||""));});gravityWrapped=[];
    document.documentElement.classList.remove("bd-gravity-active");
  }

  function syncBoss(enabled, startedAt) {
    if(!enabled){
      if(bossTimer)clearInterval(bossTimer);
      bossTimer=0;bossHud?._bdCleanup?.();bossHud?.remove();bossHud=null;
      return;
    }
    const parsedStart=Date.parse(startedAt||"");
    const sharedStart=Number.isFinite(parsedStart)?parsedStart:Date.UTC(2026,0,1);
    if(bossHud){bossHud.dataset.startedAt=String(sharedStart);return;}
    bossHud=document.createElement("section");
    bossHud.id="communityBossHud";
    bossHud.setAttribute("aria-label","Catcube boss event");
    bossHud.dataset.startedAt=String(sharedStart);
    bossHud.innerHTML='<div class="bd-boss-top"><strong>Catcube boss</strong><span id="bdBossHealthText">Loading health...</span></div><div class="bd-boss-health"><span id="bdBossHealthFill"></span></div><div class="bd-player-health"><span id="bdPlayerHp">100 / 100 HP</span><i><b id="bdPlayerHpFill"></b></i></div><div class="bd-boss-name"><input id="bdBossNameInput" maxlength="18" autocomplete="nickname" placeholder="Your boss-fight name"><button id="bdBossNameSave" type="button">Set name</button><label class="bd-boss-color">Cursor <input id="bdBossCursorColor" type="color" value="#a99aff" aria-label="Cursor colour"></label></div><div class="bd-boss-voice"><button id="bdBossMicToggle" type="button" disabled>Connecting voice...</button><span id="bdBossVoiceStatus" role="status" aria-live="polite">Joining voice room...</span></div><div id="bdBossPlayers">Connecting players...</div><div id="bdBossConnectionRow" style="display:flex;align-items:flex-start;gap:8px;margin:6px 0"><div id="bdBossConnectionStatus" role="status" aria-live="polite" style="flex:1;min-width:0;overflow-wrap:anywhere">Connecting to multiplayer...</div><button id="bdBossCopyError" type="button" style="flex:none;padding:6px 10px;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:12px">Copy error</button></div><div class="bd-boss-arena"><img id="bdBossCat" src="/cat-icon.svg" alt="Moving boss cat"><span id="bdBossMessage" role="status">Hit the cat to help everyone.</span></div><div id="bdBossCursors" aria-hidden="true"></div>';
    document.body.append(bossHud);
    const deathScreen=document.createElement("section");
    deathScreen.id="bdBossDeathScreen";
    deathScreen.hidden=true;
    deathScreen.setAttribute("role","dialog");
    deathScreen.setAttribute("aria-modal","true");
    deathScreen.setAttribute("aria-labelledby","bdBossDeathTitle");
    deathScreen.innerHTML='<div class="bd-boss-death-card"><div class="bd-boss-death-mark">×</div><h2 id="bdBossDeathTitle">You died</h2><p>You were taken out by the Catcube Boss.</p><div class="bd-boss-death-actions"><a href="/" class="bd-boss-home-button">Go back to homepage</a><button type="button" id="bdBossRetry">Retry</button></div></div>';
    document.body.append(deathScreen);
    const showDeathScreen=()=>{if(deathScreen.hidden){deathScreen.hidden=false;deathScreen.querySelector("#bdBossRetry")?.focus();}};
    const hideDeathScreen=()=>{deathScreen.hidden=true;};
    const cat=document.getElementById("bdBossCat");
    const cursorLayer=document.getElementById("bdBossCursors");
    document.body.append(cat,cursorLayer);
    const playerHp=document.getElementById("bdPlayerHp");
    const playerHpFill=document.getElementById("bdPlayerHpFill");
    const nameInput=document.getElementById("bdBossNameInput");
    const nameSave=document.getElementById("bdBossNameSave");
    const connectionStatus=document.getElementById("bdBossConnectionStatus");
    const copyErrorButton=document.getElementById("bdBossCopyError");
    copyErrorButton?.addEventListener("click",async()=>{
      const errorText=connectionStatus?.textContent?.trim()||"No multiplayer error is currently available.";
      const original=copyErrorButton.textContent;
      try{
        if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(errorText);
        else{
          const field=document.createElement("textarea");field.value=errorText;field.setAttribute("readonly","");
          field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();
          const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("Copy unavailable");
        }
        copyErrorButton.textContent="Copied";
      }catch(_){copyErrorButton.textContent="Select error";if(connectionStatus){const range=document.createRange();range.selectNodeContents(connectionStatus);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);}}
      setTimeout(()=>{if(copyErrorButton.isConnected)copyErrorButton.textContent=original;},1600);
    });
    const voiceToggle=document.getElementById("bdBossMicToggle");
    const voiceStatus=document.getElementById("bdBossVoiceStatus");
    const setVoiceStatus=(message)=>{if(voiceStatus)voiceStatus.textContent=message;};
    const setVoiceButton=(message,disabled=true)=>{if(voiceToggle){voiceToggle.textContent=message;voiceToggle.disabled=disabled;}};
    async function connectBossVoice(){
      if(bossVoiceConnectPromise)return bossVoiceConnectPromise;
      const attempt=++bossVoiceAttempt;
      bossVoiceConnectPromise=(async()=>{
        try{
          if(!window.Photon?.Voice?.LoadBalancingVoiceClient)throw new Error("Photon Voice SDK did not load. Refresh the page and try again.");
          await new Promise((resolve,reject)=>{
            let settled=false;
            const timer=setTimeout(()=>{if(!settled){settled=true;reject(new Error("Photon Voice SDK initialization timed out."));}},15000);
            try{window.Photon.setOnLoad(()=>{if(!settled){settled=true;clearTimeout(timer);resolve();}});}
            catch(error){clearTimeout(timer);reject(error);}
          });
          const settingsResponse=await fetch(API+"/rest/v1/site_settings?setting_key=eq.photon_voice_app_id&select=setting_value&limit=1",{headers:headers(),cache:"no-store"});
          if(!settingsResponse.ok)throw new Error("Could not read Photon Voice App ID ("+settingsResponse.status+").");
          const settingsRows=await settingsResponse.json();
          const appId=String(settingsRows?.[0]?.setting_value||"").trim();
          if(!appId)throw new Error("Photon Voice App ID is missing. Admin: Live Events → Photon Voice.");
          if(attempt!==bossVoiceAttempt||!bossHud?.isConnected)return;
          try{
            Photon.Voice.setLogLevel(Photon.LogLevel.INFO);
            Photon.Voice.setLogFunc((level,message)=>{
              const detail=String(message||"");
              if(/microphone|getUserMedia|permission|audio.?input|media.?device/i.test(detail)){
                console.warn("[Bingus Dingus] Photon Voice:",detail);
                if(/denied|notallowed|permission/i.test(detail)){
                  setVoiceButton("Enable microphone",false);
                  setVoiceStatus("Quest Browser blocked microphone access. Allow the mic for bingusdingus.pages.dev in site permissions, then try again.");
                }
              }
            });
          }catch(_){}
          const client=new Photon.Voice.LoadBalancingVoiceClient(Photon.ConnectionProtocol.Wss,appId,"bingusdingus-voice-v1");
          bossVoiceClient=client;
          client.voiceClient.setOnRemoteVoiceInfoAction((playerNumber,voiceNumber,info)=>{
            if(info?.codec===Photon.Voice.Codec.AUDIO_OPUS)return client.handleRemoteVoiceAudio(info,200);
            return null;
          });
          const State=Photon.LoadBalancing.LoadBalancingClient.State;
          client.onStateChange=(state)=>{
            if(attempt!==bossVoiceAttempt||!bossHud?.isConnected)return;
            if(state===State.JoinedLobby){
              setVoiceStatus("Connecting to shared voice room...");
              client.joinRoom("bingusdingus-catcube-boss-voice-v1",{createIfNotExists:true},{maxPlayers:100,roomTTL:0,playerTTL:10000});
            }else if(state===State.Joined){
              bossVoiceReady=true;
              setVoiceStatus("Voice connected · microphone off");
              setVoiceButton("Enable microphone",false);
            }else if(state===State.Disconnected){
              bossVoiceReady=false;
              setVoiceButton("Voice disconnected",true);
              setVoiceStatus("Voice disconnected. Reopen the boss event to reconnect.");
            }
          };
          client.onError=(code,message)=>{
            console.warn("[Bingus Dingus] Photon Voice error:",code,message);
            setVoiceStatus("Voice error "+code+": "+String(message||"Connection failed").slice(0,120));
          };
          setVoiceStatus("Connecting to Photon Voice...");
          client.connectToRegionMaster("EU");
        }catch(error){
          if(attempt!==bossVoiceAttempt)return;
          console.warn("[Bingus Dingus] Voice connection failed:",error);
          setVoiceStatus(error.message||"Could not connect to voice.");
          setVoiceButton("Voice unavailable",true);
        }finally{
          if(attempt===bossVoiceAttempt)bossVoiceConnectPromise=null;
        }
      })();
      return bossVoiceConnectPromise;
    }
    function toggleBossMic(){
      if(!bossVoiceReady||!bossVoiceClient){setVoiceStatus("Wait for the voice room to connect.");return;}
      if(bossMicVoice){
        if(bossMicWatchTimer)clearInterval(bossMicWatchTimer);bossMicWatchTimer=0;
        try{Photon.Voice.dispose(bossMicSource);Photon.Voice.dispose(bossMicVoice);}catch(_){}
        bossMicSource=null;bossMicVoice=null;
        setVoiceButton("Enable microphone",false);
        setVoiceStatus("Microphone muted · voice connected");
        return;
      }
      if(!navigator.mediaDevices?.getUserMedia){
        setVoiceStatus("Microphone capture is unavailable. Check that this page is open over HTTPS in Quest Browser.");
        return;
      }
      setVoiceButton("Requesting microphone...",true);
      setVoiceStatus("Allow microphone access in the Quest Browser prompt...");
      try{
        // Keep Photon microphone creation directly inside the user tap.
        const info=Photon.Voice.createOpusVoiceInfo(48000,1,60000,30000);
        const source=Photon.Voice.createMicrophone("",info);
        bossMicSource=source;
        bossMicVoice=bossVoiceClient.voiceClient.createLocalVoiceAudioFromSource(info,source);
        let checks=0;
        if(bossMicWatchTimer)clearInterval(bossMicWatchTimer);
        bossMicWatchTimer=setInterval(()=>{
          const inputs=window.Module?.PhotonVoice_WebAudioMicIn_Inputs;
          if(inputs&&inputs.size>0){
            clearInterval(bossMicWatchTimer);bossMicWatchTimer=0;
            setVoiceButton("Mute microphone",false);
            setVoiceStatus("Microphone on · voice connected");
          }else if(++checks>=40){
            clearInterval(bossMicWatchTimer);bossMicWatchTimer=0;
            try{Photon.Voice.dispose(bossMicSource);Photon.Voice.dispose(bossMicVoice);}catch(_){}
            bossMicSource=null;bossMicVoice=null;
            setVoiceButton("Enable microphone",false);
            setVoiceStatus("Microphone did not open. Allow mic access for bingusdingus.pages.dev, then try again.");
          }
        },250);
      }catch(error){
        try{if(bossMicSource)Photon.Voice.dispose(bossMicSource);}catch(_){}
        bossMicSource=null;bossMicVoice=null;
        setVoiceButton("Enable microphone",false);
        setVoiceStatus("Could not start microphone: "+(error.message||error.name||"unknown error"));
        console.warn("[Bingus Dingus] Photon microphone startup failed:",error);
      }
    }
    voiceToggle?.addEventListener("click",toggleBossMic);
    const colorInput=document.getElementById("bdBossCursorColor");
    const cleanName=v=>(String(v||"").replace(/[<>\x00-\x1f]/g,"").trim().slice(0,18)||"Player");
    let playerName=localStorage.getItem("bd_boss_player_name")||"";
    let cursorColor=localStorage.getItem("bd_boss_cursor_color")||"#a99aff";
    if(!/^#[0-9a-f]{6}$/i.test(cursorColor))cursorColor="#a99aff";
    document.documentElement.style.setProperty("--bd-boss-cursor-color",cursorColor);
    nameInput.value=playerName;colorInput.value=cursorColor;
    const playerId=crypto.randomUUID?.()||("p"+Math.random().toString(36).slice(2));
    let x=0,y=0,last=0,frame=0,hp=100,shots=[],presenceClient=null,presenceChannel=null,presenceTimer=0,presenceRetryTimer=0,presenceAttempt=0,lastTrack=0,lastHitAt=0,remotePlayers={},markerNodes=new Map(),spawnedAttack=-1;
    let hitBusy=false,lastRenderPlayers=0,presenceConnected=false;
    window.__bdBossCursor=window.__bdBossCursor||{x:innerWidth/2,y:innerHeight/2};
    const message=document.getElementById("bdBossMessage");
    const setMessage=value=>{if(message)message.textContent=value;};
    const retryFight=()=>{
      hp=100;
      shots.forEach(projectile=>projectile.el?.remove());
      shots=[];
      playerHp.textContent="100 / 100 HP";
      playerHpFill.style.width="100%";
      hideDeathScreen();
      setMessage("You're back in the fight. Watch for the next attack.");
      trackPresence(true);
    };
    document.getElementById("bdBossRetry").addEventListener("click",retryFight);
    const saveName=()=>{playerName=cleanName(nameInput.value);nameInput.value=playerName;localStorage.setItem("bd_boss_player_name",playerName);trackPresence(true);};
    nameSave.addEventListener("click",saveName);
    nameInput.addEventListener("keydown",e=>{if(e.key==="Enter")saveName();});
    colorInput.addEventListener("input",()=>{cursorColor=colorInput.value;document.documentElement.style.setProperty("--bd-boss-cursor-color",cursorColor);localStorage.setItem("bd_boss_cursor_color",cursorColor);trackPresence(true);});
    const renderPlayers=()=>{
      const list=document.getElementById("bdBossPlayers"),layer=document.getElementById("bdBossCursors");
      if(!list||!layer)return;
      const players=Object.entries(remotePlayers).filter(([,p])=>p&&p.id!==playerId);
      if(presenceConnected)list.textContent=((presenceChannel?.room?.playerCount)||players.length+1)+" fighting";
      const active=new Set();
      for(const [id,p] of players){
        active.add(id);
        let marker=markerNodes.get(id);
        if(!marker){
          marker=document.createElement("div");marker.className="bd-boss-remote-cursor";
          const dot=document.createElement("i"),label=document.createElement("span");
          marker.append(dot,label);layer.append(marker);markerNodes.set(id,marker);
        }
        marker.style.left=clamp(Number(p.x)||0,0,1)*innerWidth+"px";
        marker.style.top=clamp(Number(p.y)||0,0,1)*innerHeight+"px";
        marker.querySelector("i").style.background=p.color||"#a99aff";
        marker.querySelector("span").textContent=(p.name||"Player")+" · "+clamp(Number(p.hp)||0,0,100)+" HP";
      }
      for(const [id,node] of markerNodes)if(!active.has(id)){node.remove();markerNodes.delete(id);}
    };
    async function trackPresence(force=false){
      if(!presenceChannel)return;
      const now=Date.now();if(!force&&now-lastTrack<50)return;lastTrack=now;
      const cursor=window.__bdBossCursor||{x:innerWidth/2,y:innerHeight/2};
      const state={id:playerId,name:cleanName(playerName),x:clamp(cursor.x/Math.max(1,innerWidth),0,1),y:clamp(cursor.y/Math.max(1,innerHeight),0,1),color:cursorColor,hp,updated:now};
      try{presenceChannel.sendEvent(1,state,{reliable:false});}catch(_){}
    }
    function schedulePhotonRetry(text){
      const list=document.getElementById("bdBossPlayers");
      const connectionStatus=document.getElementById("bdBossConnectionStatus");
      presenceConnected=false;
      if(connectionStatus&&text)connectionStatus.textContent=text;
      if(list)list.textContent="Multiplayer disconnected";
      if(presenceRetryTimer)return;
      presenceRetryTimer=setTimeout(()=>{
        presenceRetryTimer=0;
        if(!bossHud?.isConnected)return;
        try{presenceClient?.dispose();}catch(_){}
        presenceClient=null;presenceChannel=null;connectPresence();
      },5000);
    }
    async function connectPresence(){
      const attempt=++presenceAttempt;
      const list=document.getElementById("bdBossPlayers");
      try{
        presenceConnected=false;
        if(list)list.textContent="Connecting to Photon...";
        const connectionStatusStart=document.getElementById("bdBossConnectionStatus");
        if(connectionStatusStart&&!connectionStatusStart.textContent.startsWith("Live player connection failed:"))connectionStatusStart.textContent="Connecting to multiplayer...";
        const settingsResponse=await fetch(API+"/rest/v1/site_settings?setting_key=eq.photon_app_id&select=setting_value&limit=1",{headers:headers(),cache:"no-store"});
        if(!settingsResponse.ok)throw new Error("Could not read the Photon App ID setting ("+settingsResponse.status+"). Check public read access for site_settings.");
        const settingsRows=await settingsResponse.json();
        const appId=String(settingsRows?.[0]?.setting_value||"").trim();
        if(!appId)throw new Error("Photon App ID is missing. Save it in Admin → Live Events → Photon Realtime.");
        const moduleUrl="/vendor/photon-realtime-core/index.js?v=photon-api7";
        const wasmUrl="/vendor/photon-realtime-core/native/realtimecore.wasm?v=photon-wasm7";
        let photon;
        try{
          const wasmResponse=await fetch(wasmUrl,{cache:"no-store"});
          if(!wasmResponse.ok)throw new Error("Self-hosted Photon WASM file is missing ("+wasmResponse.status+").");
          const wasmBytes=await wasmResponse.arrayBuffer();
          if(wasmBytes.byteLength<100000||new Uint8Array(wasmBytes,0,4).some((byte,index)=>byte!==[0,97,115,109][index]))throw new Error("Self-hosted Photon WASM file is invalid.");
          if(typeof WebAssembly==="undefined"||typeof WebAssembly.Module!=="function")throw new Error("This browser does not support WebAssembly.Module.");
          const wasmModule=new WebAssembly.Module(wasmBytes);
          const wasmExports=WebAssembly.Module.exports(wasmModule);
          if(!wasmExports.some(entry=>entry.kind==="memory"&&entry.name==="Z"))throw new Error("Photon WASM export mismatch. Expected memory export Z; received: "+wasmExports.filter(entry=>entry.kind==="memory").map(entry=>entry.name).join(", "));
          photon=await import(moduleUrl);
        }catch(error){
          throw new Error("Could not load the self-hosted Photon SDK. "+(error?.message||String(error)));
        }
        if(typeof photon.createRealtimeClient!=="function")throw new Error("Self-hosted Photon SDK is missing createRealtimeClient.");
        const client=await photon.createRealtimeClient({appId,appVersion:"bingusdingus-catcube-boss-v1",wasm:{url:wasmUrl},autoPump:{intervalMs:33}});
        if(attempt!==presenceAttempt){client.dispose();return;}
        presenceClient=client;
        client.on("disconnected",({cause}={})=>{
          if(attempt!==presenceAttempt)return;
          let detail="";try{detail=cause?.message||cause?.code||String(cause||"");}catch(_){}
          schedulePhotonRetry("Photon disconnected"+(detail?": "+detail:"")+". Reconnecting...");
        });
        client.on("error",error=>console.warn("[Bingus Dingus] Photon client error:",error));
        client.on("playerJoined",()=>{if(attempt!==presenceAttempt)return;trackPresence(true);renderPlayers();});
        client.on("playerLeft",({playerNumber}={})=>{delete remotePlayers[String(playerNumber)];renderPlayers();});
        client.onEvent(1,({senderNumber,data})=>{
          if(attempt!==presenceAttempt||!data||typeof data!=="object")return;
          if(String(data.id||"")===playerId)return;
          remotePlayers[String(senderNumber)]={id:String(data.id||senderNumber),name:cleanName(data.name),x:clamp(Number(data.x)||0,0,1),y:clamp(Number(data.y)||0,0,1),color:/^#[0-9a-f]{6}$/i.test(data.color||"")?data.color:"#a99aff",hp:clamp(Number(data.hp)||0,0,100),updated:Date.now()};
        });
        client.onEvent(2,({data})=>{
          if(attempt!==presenceAttempt)return;
          refreshBoss();
          if(data?.id!==playerId)animateBossHit();
          const amount=clamp(Number(data?.damage)||0,0,20);
          setMessage(amount>0?cleanName(data?.name||"Someone")+" dealt -"+amount+" HP!":cleanName(data?.name||"Someone")+" hit the Catcube boss!");
        });
        await client.connect();
        if(attempt!==presenceAttempt){client.dispose();return;}
        await client.joinOrCreateRoom("bingusdingus-catcube-boss-v1",{maxPlayers:100});
        if(attempt!==presenceAttempt){client.dispose();return;}
        presenceChannel=client;
        clearTimeout(presenceRetryTimer);presenceRetryTimer=0;
        presenceConnected=true;
        if(list)list.textContent=(client.room?.playerCount||1)+" fighting";
        const connectionStatus=document.getElementById("bdBossConnectionStatus");
        if(connectionStatus)connectionStatus.textContent="Multiplayer connected";
        await trackPresence(true);
        if(!presenceTimer)presenceTimer=setInterval(()=>{
          trackPresence(true);
          const cutoff=Date.now()-3500;
          for(const [id,p] of Object.entries(remotePlayers))if((p.updated||0)<cutoff)delete remotePlayers[id];
          renderPlayers();
        },500);
        renderPlayers();
      }catch(error){
        console.warn("[Bingus Dingus] Photon connection failed:",error);
        if(attempt!==presenceAttempt)return;
        try{presenceClient?.dispose();}catch(_){}
        presenceClient=null;presenceChannel=null;presenceConnected=false;
        const detail="Live player connection failed: "+(error?.message||String(error));
        console.warn("[Bingus Dingus] Photon connection failure detail:",detail,error);
        schedulePhotonRetry(detail);
      }
    }
    const bossPositionAt=elapsed=>{
      const seconds=Math.max(0,elapsed)/1000;
      const travel=seconds+1.05*Math.sin(seconds*.16);
      return {x:.5+.32*Math.sin(travel*.43),y:.5+.22*Math.sin(travel*.31+1.1)};
    };
    const randomFor=(index,salt)=>{
      const value=Math.sin(index*127.1+salt*311.7)*43758.5453;
      return value-Math.floor(value);
    };
    function animateBossHit(){
      cat.classList.add("bd-cat-hit");
      setTimeout(()=>cat.classList.remove("bd-cat-hit"),220);
      const rect=cat.getBoundingClientRect();
      for(let k=0;k<4;k++){
        const bit=document.createElement("i");bit.className="bd-cat-shard";
        bit.style.position="fixed";bit.style.left=(rect.left+rect.width/2)+"px";bit.style.top=(rect.top+rect.height/2)+"px";
        bit.style.setProperty("--sx",(Math.random()*110-55)+"px");bit.style.setProperty("--sy",(Math.random()*110-55)+"px");
        document.body.append(bit);setTimeout(()=>bit.remove(),850);
      }
    }
    async function damageBoss(){
      const now=Date.now();if(hitBusy||now-lastHitAt<220)return;
      hitBusy=true;lastHitAt=now;
      try{
        const response=await fetch(API+"/rest/v1/rpc/damage_community_boss",{method:"POST",headers:{...headers(),"Content-Type":"application/json"},body:"{}"});
        if(!response.ok)throw new Error("Could not damage the shared boss. Check the live-events SQL migration and RPC permissions.");
        const data=await response.json(),boss=Array.isArray(data)?data[0]:data;
        if(boss){
          const text=document.getElementById("bdBossHealthText"),fill=document.getElementById("bdBossHealthFill");
          if(text)text.textContent=boss.hp.toLocaleString()+" / "+boss.max_hp.toLocaleString()+" HP";
          if(fill)fill.style.width=clamp(boss.hp/boss.max_hp*100,0,100)+"%";
          const damage=clamp(Number(boss.damage)||0,0,20);
          setMessage(boss.hp<=0?"Catcube boss defeated!":damage>0?"You dealt -"+damage+" HP!":"The boss is already defeated.");
          if(Number(boss.hp)<=0)refresh();
          animateBossHit();
          try{presenceChannel?.sendEvent(2,{id:playerId,name:cleanName(playerName),hp:boss?.hp,damage,at:Date.now()});}catch(_){}
          return;
        }
        animateBossHit();
      }catch(error){setMessage(error.message||"Could not hit the boss.");}
      finally{hitBusy=false;}
    }
    cat.addEventListener("click",damageBoss);
    const move=e=>{
      window.__bdBossCursor={x:e.clientX,y:e.clientY};
      trackPresence();
    };
    window.addEventListener("pointermove",move,{passive:true});
    const resize=()=>{renderPlayers();trackPresence(true);};
    window.addEventListener("resize",resize,{passive:true});
    const tick=now=>{
      if(!bossHud?.isConnected)return;
      frame=requestAnimationFrame(tick);
      if(document.hidden){last=now;return;}
      if(last&&now-last<32)return;
      last=now;
      const elapsed=Math.max(0,Date.now()-(Number(bossHud.dataset.startedAt)||Date.UTC(2026,0,1)));
      const position=bossPositionAt(elapsed);
      const cx=clamp(position.x*innerWidth,32,Math.max(32,innerWidth-32));
      const cy=clamp(position.y*innerHeight,82,Math.max(82,innerHeight-32));
      x=cx;y=cy;
      cat.style.left=(cx-27)+"px";cat.style.top=(cy-27)+"px";cat.style.transform="none";
      const interval=3200,attackIndex=Math.floor(elapsed/interval),attackAge=elapsed-attackIndex*interval;
      if(attackIndex>spawnedAttack){
        spawnedAttack=attackIndex;
        const duration=1500+randomFor(attackIndex,5)*450;
        if(attackAge<duration){
          const startPos=bossPositionAt(attackIndex*interval);
          const volleySize=3+Math.floor(randomFor(attackIndex,9)*3);
          const type=attackIndex%2===0?"🔥":"🔪";
          for(let volley=0;volley<volleySize;volley++){
            const spread=(volley-(volleySize-1)/2);
            const projectileData={index:attackIndex,el:null,start:attackIndex*interval+volley*75,duration,sx:startPos.x,sy:startPos.y,tx:clamp(.5+(randomFor(attackIndex,1+volley)*.42)+spread*.045,.08,.92),ty:clamp(.5+(randomFor(attackIndex,20+volley)*.34)+spread*.035,.12,.88),type,hitLocal:false};
            const projectile=document.createElement("span");
            projectile.className="bd-boss-projectile";
            projectile.textContent=type;
            document.body.append(projectile);
            projectileData.el=projectile;
            shots.push(projectileData);
          }
        }
      }
      const cursor=window.__bdBossCursor||{x:innerWidth/2,y:innerHeight/2};
      shots=shots.filter(projectile=>{
        const age=elapsed-projectile.start;
        if(age<0||age>projectile.duration){projectile.el?.remove();return false;}
        const progress=clamp(age/projectile.duration,0,1);
        const px=projectile.sx+(projectile.tx-projectile.sx)*progress;
        const py=projectile.sy+(projectile.ty-projectile.sy)*progress;
        projectile.el.style.left=(px*innerWidth)+"px";projectile.el.style.top=(py*innerHeight)+"px";
        if(!projectile.hitLocal){
          const dx=(cursor.x/Math.max(1,innerWidth)-px)*innerWidth;
          const dy=(cursor.y/Math.max(1,innerHeight)-py)*innerHeight;
          if(Math.hypot(dx,dy)<25&&!projectile.hitLocal&&hp>0){
            projectile.hitLocal=true;hp=Math.max(0,hp-5);
            const customCursor=document.getElementById("customCursor");
            const awayX=(cursor.x/Math.max(1,innerWidth)-px),awayY=(cursor.y/Math.max(1,innerHeight)-py);
            const magnitude=Math.max(1,Math.hypot(awayX,awayY));
            if(customCursor){
              customCursor.style.setProperty("--bd-cursor-knock-x",(awayX/magnitude*34)+"px");
              customCursor.style.setProperty("--bd-cursor-knock-y",(awayY/magnitude*34)+"px");
              customCursor.classList.remove("bd-boss-cursor-knock");
              void customCursor.offsetWidth;
              customCursor.classList.add("bd-boss-cursor-knock");
              setTimeout(()=>customCursor.classList.remove("bd-boss-cursor-knock"),520);
            }
            playerHp.textContent=hp+" / 100 HP";playerHpFill.style.width=hp+"%";trackPresence(true);
            if(hp===0){setMessage("You were defeated by the Catcube Boss.");showDeathScreen();}
          }
        }
        return true;
      });
      if(now-lastRenderPlayers>120){lastRenderPlayers=now;renderPlayers();}
    };
    frame=requestAnimationFrame(tick);
    connectPresence();connectBossVoice();refreshBoss();bossTimer=setInterval(refreshBoss,3000);
    bossHud._bdCleanup=()=>{
      hideDeathScreen();deathScreen.remove();
      presenceAttempt++;
      cancelAnimationFrame(frame);clearInterval(bossTimer);clearInterval(presenceTimer);clearTimeout(presenceRetryTimer);
      window.removeEventListener("pointermove",move);window.removeEventListener("resize",resize);
      shots.forEach(p=>p.el?.remove());markerNodes.forEach(node=>node.remove());markerNodes.clear();
      try{presenceClient?.dispose();}catch(_){}presenceClient=null;presenceChannel=null;presenceConnected=false;
      bossVoiceAttempt++;bossVoiceReady=false;bossVoiceConnectPromise=null;
      try{if(bossMicSource)Photon.Voice.dispose(bossMicSource);if(bossMicVoice)Photon.Voice.dispose(bossMicVoice);}catch(_){}
      if(bossMicWatchTimer)clearInterval(bossMicWatchTimer);bossMicWatchTimer=0;
      bossMicSource=null;bossMicVoice=null;
      try{bossVoiceClient?.disconnect();}catch(_){}
      try{bossVoiceClient?.dispose();}catch(_){}
      bossVoiceClient=null;
    };
  }

  async function refreshBoss() {
    const text=document.getElementById("bdBossHealthText"),fill=document.getElementById("bdBossHealthFill"),message=document.getElementById("bdBossMessage");
    if(!text||!fill||!message)return;
    try {
      const response=await fetch(API+"/rest/v1/community_boss_state?id=eq.1&select=hp,max_hp,defeated_at",{headers:headers(),cache:"no-store"});
      if(!response.ok)throw new Error("Run supabase/live-events-boss.sql in Supabase SQL Editor.");
      const rows=await response.json();if(!rows.length)throw new Error("Boss state is missing. Run the live-events SQL migration.");
      const boss=rows[0],percent=clamp((boss.hp/boss.max_hp)*100,0,100);
      text.textContent=boss.hp.toLocaleString()+" / "+boss.max_hp.toLocaleString()+" HP";
      fill.style.width=percent+"%";
      message.textContent=boss.hp<=0?"Boss defeated!": "Everyone hit it together.";
      if(Number(boss.hp)<=0)refresh();
    } catch(error) { text.textContent="Setup needed";message.textContent=error.message; }
  }

  async function damageBoss() {
    const message=document.getElementById("bdBossMessage");if(!message||bossBusy)return;bossBusy=true;
    try{
      const response=await fetch(API+"/rest/v1/rpc/damage_community_boss",{method:"POST",headers:{...headers(),"Content-Type":"application/json"},body:"{}"});
      if(!response.ok)throw new Error("Run supabase/live-events-boss.sql in Supabase SQL Editor.");
      const data=await response.json(),boss=Array.isArray(data)?data[0]:data;
      if(boss){const text=document.getElementById("bdBossHealthText"),fill=document.getElementById("bdBossHealthFill");if(text)text.textContent=boss.hp.toLocaleString()+" / "+boss.max_hp.toLocaleString()+" HP";if(fill)fill.style.width=clamp(boss.hp/boss.max_hp*100,0,100)+"%";message.textContent=boss.hp<=0?"Boss defeated!":"Hit shared — everyone sees the damage.";}
      if(presenceChannel)presenceChannel.sendEvent(2,{name:localStorage.getItem("bd_boss_player_name")||"Player",hp:boss?.hp});
    }catch(error){message.textContent=error.message;}finally{bossBusy=false;}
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
    setInterval(()=>{refresh();if(!document.getElementById("adminArea")?.classList.contains("hidden"))loadActivityLog();},4000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  });
})();