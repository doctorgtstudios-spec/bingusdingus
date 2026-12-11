
    const SUPABASE_URL = "https://rpihduffjazxxgzaalvd.supabase.co";
    const SUPABASE_ANON_KEY = "sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQXW";

    const DISCORD_USER_ID = "1373579197208985742";

    // Lightweight decorative snowfall; respects reduced-motion preferences.
    (() => {
      const canvas = document.getElementById("snowCanvas");
      const ctx = canvas && canvas.getContext("2d");
      if (!ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      let width = 0, height = 0, flakes = [];
      const amount = Math.min(110, Math.max(35, Math.floor(window.innerWidth / 12)));
      function resizeSnow() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = width + "px";
        canvas.style.height = height + "px";
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        flakes = Array.from({ length: amount }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: Math.random() * 2.1 + 0.6,
          speed: Math.random() * 1.15 + 0.65,
          drift: (Math.random() - 0.5) * 0.45,
          opacity: Math.random() * 0.55 + 0.2
        }));
      }
      let lastSnowFrame = 0;
      let snowFrame = 0;
      function drawSnow(timestamp = 0) {
        snowFrame = 0;
        if (document.hidden) return;
        if (timestamp - lastSnowFrame < 16.67) {
          snowFrame = requestAnimationFrame(drawSnow);
          return;
        }
        lastSnowFrame = timestamp;
        ctx.clearRect(0, 0, width, height);
        for (const flake of flakes) {
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255," + flake.opacity + ")";
          ctx.fill();
          flake.y += flake.speed;
          flake.x += flake.drift + Math.sin(flake.y * 0.012) * 0.18;
          if (flake.y > height + 5) {
            flake.y = -5;
            flake.x = Math.random() * width;
          }
          if (flake.x < -5) flake.x = width + 5;
          if (flake.x > width + 5) flake.x = -5;
        }
        snowFrame = requestAnimationFrame(drawSnow);
      }
      resizeSnow();
      window.addEventListener("resize", resizeSnow, { passive: true });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          if (snowFrame) cancelAnimationFrame(snowFrame);
          snowFrame = 0;
        } else {
          lastSnowFrame = 0;
          if (!snowFrame) snowFrame = requestAnimationFrame(drawSnow);
        }
      });
      snowFrame = requestAnimationFrame(drawSnow);
    })();

    const VISITOR_ID_KEY = "bd_visitor_id";
    const visitorId = localStorage.getItem(VISITOR_ID_KEY) || crypto.randomUUID();
    localStorage.setItem(VISITOR_ID_KEY, visitorId);
    let visitorBanState = { checked: false, banned: false };
    const visitorBanPromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      try {
        const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/is_visitor_banned", {
          method: "POST",
          headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ p_visitor_id: visitorId }),
          signal: controller.signal
        });
        if (!response.ok) throw new Error("Ban status unavailable");
        visitorBanState.banned = await response.json() === true;
      } catch (error) {
        console.warn("Could not verify visitor ban:", error);
      } finally {
        clearTimeout(timeout);
        visitorBanState.checked = true;
      }
      return visitorBanState;
    })();
    let isSiteAdmin = false;
    async function applyVisitorBanState() {
      const state = await visitorBanPromise;
      if (!state.banned) return false;
      document.querySelectorAll(".visitor-interaction").forEach(el => el.classList.add("hidden"));
      document.querySelectorAll(".visitor-ban-notice").forEach(el => el.classList.remove("hidden"));
      return true;
    }
    let allAnnouncements = [];
    let searchQuery = "";
    let selectedCategory = "";
    let currentAudioUrl = "";
    let entryWasClicked = false;
    const audioEl = document.getElementById("siteAudio");
    const audioCard = document.getElementById("musicCard");
    const audioPlayBtn = document.getElementById("audioPlayBtn");
    const audioVolume = document.getElementById("audioVolume");
    const musicTitle = document.getElementById("musicTitle");
    const musicArtist = document.getElementById("musicArtist");
    const musicAdminStatus = document.getElementById("musicAdminStatus");
    function formatAudioTime(seconds){
      if(!Number.isFinite(seconds)||seconds<0)return "0:00";
      const mins=Math.floor(seconds/60),secs=Math.floor(seconds%60);
      return mins+":"+String(secs).padStart(2,"0");
    }
    function updateAudioPlayState(){
      const playing=!audioEl.paused&&!audioEl.ended;
      audioPlayBtn.classList.toggle("is-playing",playing);
      audioPlayBtn.setAttribute("aria-label",playing?"Pause audio":"Play audio");
      audioCard.classList.toggle("is-playing",playing);
      audioStopBtn?.classList.toggle("is-stopped",!playing);
    }
    const audioTrackIcon=document.getElementById("audioTrackIcon");
    function renderAudioFile(url,name,author,iconUrl){
      if(!url||!/^https:\/\//i.test(url)){
        currentAudioUrl="";audioEl.pause();audioEl.removeAttribute("src");audioEl.load();audioCard.classList.add("hidden");return;
      }
      const changed=url!==currentAudioUrl;currentAudioUrl=url;
      if(changed){audioEl.pause();audioEl.src=url;audioEl.loop=true;audioEl.load();}
      musicTitle.textContent=(name||"Now playing").replace(/\.[^.]+$/,"");
      musicArtist.textContent=author||"Bingus Dingus";
      if(audioTrackIcon){if(iconUrl){audioTrackIcon.src=iconUrl;audioTrackIcon.hidden=false;}else{audioTrackIcon.removeAttribute("src");audioTrackIcon.hidden=true;}}
      audioCard.classList.remove("hidden");updateAudioPlayState();
      if(changed&&document.body.classList.contains("bd-entered"))audioEl.play().catch(error=>console.info("Browser did not allow audio autoplay:",error));
    }
    async function loadMusicSettings(){
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=in.(music_audio_url,music_audio_name,music_track_title,music_track_author,music_track_icon_url)&select=setting_key,setting_value",{
          headers:{apikey:SUPABASE_ANON_KEY,Accept:"application/json"},cache:"no-store"
        });
        if(!response.ok)throw new Error("Audio settings unavailable");
        const rows=await response.json(),settings=Object.fromEntries(rows.map(row=>[row.setting_key,row.setting_value]));
        renderAudioFile(settings.music_audio_url,settings.music_track_title||settings.music_audio_name,settings.music_track_author,settings.music_track_icon_url);
        if(entryWasClicked&&settings.music_audio_url)audioEl.play().catch(error=>console.info("Audio autoplay needs a tap:",error));
      }catch(error){console.warn("Could not load site audio:",error);}
    }
    async function loadMusicSettingsIntoAdmin(){
      if(!supabase)return;
      try{
        const {data,error}=await supabase.from("site_settings").select("setting_key,setting_value").in("setting_key",["music_audio_url","music_audio_name","music_track_title","music_track_author","music_track_icon_url"]);
        if(error)throw error;
        const settings=Object.fromEntries((data||[]).map(row=>[row.setting_key,row.setting_value]));
        const titleInput=document.getElementById("musicTrackTitle"),authorInput=document.getElementById("musicTrackAuthor");
        if(titleInput)titleInput.value=settings.music_track_title||((settings.music_audio_name||"").replace(/\.[^.]+$/,""));
        if(authorInput)authorInput.value=settings.music_track_author||"Bingus Dingus";
        if(musicAdminStatus)musicAdminStatus.textContent=settings.music_audio_name?"Current audio: "+settings.music_audio_name:"No audio uploaded.";
      }catch(error){console.warn("Could not load admin audio settings:",error);}
    }
    audioPlayBtn.addEventListener("click",async()=>{
      if(!audioEl.src)return;
      try{if(audioEl.paused)await audioEl.play();else audioEl.pause();}
      catch(error){console.warn("Audio playback was blocked:",error);}
      updateAudioPlayState();
    });
    audioEl.addEventListener("play",updateAudioPlayState);
    audioEl.addEventListener("pause",updateAudioPlayState);
    audioEl.addEventListener("ended",updateAudioPlayState);
    const audioBackBtn=document.getElementById("audioBackBtn");
    const audioForwardBtn=document.getElementById("audioForwardBtn");
    const audioStopBtn=document.getElementById("audioStopBtn");
    function seekAudioBy(seconds){
      if(!audioEl.src||!Number.isFinite(audioEl.duration))return;
      const end=Number.isFinite(audioEl.duration)?audioEl.duration:audioEl.currentTime+seconds;
      audioEl.currentTime=Math.max(0,Math.min(end,audioEl.currentTime+seconds));
    }
    audioBackBtn?.addEventListener("click",()=>seekAudioBy(-10));
    audioForwardBtn?.addEventListener("click",()=>seekAudioBy(10));
    audioStopBtn?.addEventListener("click",async()=>{
      if(!audioEl.src)return;
      if(audioEl.paused||audioEl.ended){
        try{audioEl.currentTime=0;await audioEl.play();}
        catch(error){console.warn("Audio playback could not start:",error);}
      }else{
        audioEl.pause();
        try{audioEl.currentTime=0;}catch(_){}
      }
      updateAudioPlayState();
    });
    if(audioVolume){
      const applyAudioVolume=()=>{
        const value=Math.min(1,Math.max(0,Number(audioVolume.value)));
        if(Number.isFinite(value))audioEl.volume=value;
        audioVolume.setAttribute("aria-valuenow",String(audioEl.volume));
      };
      audioVolume.addEventListener("input",applyAudioVolume);
      audioVolume.addEventListener("change",applyAudioVolume);
      audioVolume.addEventListener("pointerup",applyAudioVolume);
      audioVolume.addEventListener("keyup",applyAudioVolume);
      audioEl.addEventListener("volumechange",()=>{
        if(document.activeElement!==audioVolume)audioVolume.value=String(audioEl.volume);
        audioVolume.setAttribute("aria-valuenow",String(audioEl.volume));
      });
      audioVolume.value="0.8";
      audioEl.volume=0.8;
      audioVolume.setAttribute("aria-valuenow","0.8");
    }
    // The entry-screen click is a real user gesture, allowing audible playback
    // on browsers that block autoplay before interaction.
    document.getElementById("bdEnterGate")?.addEventListener("click",()=>{
      entryWasClicked=true;
      if(audioEl.src)audioEl.play().catch(error=>console.info("Browser did not allow audio autoplay:",error));
    },{once:true});
    document.getElementById("saveMusicBtn").addEventListener("click",async()=>{
      const file=document.getElementById("siteAudioFile").files[0];
      const iconFile=document.getElementById("musicTrackIcon").files[0];
      const trackTitle=document.getElementById("musicTrackTitle").value.trim();
      const trackAuthor=document.getElementById("musicTrackAuthor").value.trim();
      const button=document.getElementById("saveMusicBtn");
      if(!file){if(musicAdminStatus)musicAdminStatus.textContent="Choose an MP3, OGG, or WAV file first.";return;}
      const extension=(file.name.split(".").pop()||"").toLowerCase();
      const allowed=["mp3","ogg","wav"];
      if(!allowed.includes(extension)){if(musicAdminStatus)musicAdminStatus.textContent="Only MP3, OGG, and WAV files are supported.";return;}
      if(file.size>50*1024*1024){if(musicAdminStatus)musicAdminStatus.textContent="Audio files must be 50 MB or smaller.";return;}
      button.disabled=true;
      if(musicAdminStatus)musicAdminStatus.textContent="Uploading audio...";
      let stageTimer;
      const stage=(message)=>{if(musicAdminStatus)musicAdminStatus.textContent=message;};
      const withTimeout=(promise,ms,label)=>Promise.race([
        promise,
        new Promise((_,reject)=>setTimeout(()=>reject(new Error(label+" timed out. Check your connection and try again.")),ms))
      ]);
      try{
        stage("Connecting to storage...");
        const client=await withTimeout(initializeAdminSdk(),20000,"Supabase connection");
        if(!client)throw new Error("Admin connection is unavailable.");
        const path="site-audio/"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
        const contentType=extension==="mp3"?"audio/mpeg":extension==="ogg"?"audio/ogg":"audio/wav";
        stage("Uploading audio (0%)...");
        let uploadPercent=0;
        stageTimer=setInterval(()=>{uploadPercent=Math.min(95,uploadPercent+1);stage("Uploading audio... "+uploadPercent+"% (estimate)");},1800);
        const {error:uploadError}=await withTimeout(client.storage.from("announcements").upload(path,file,{upsert:false,contentType}),120000,"Audio upload");
        clearInterval(stageTimer);stageTimer=null;
        if(uploadError)throw uploadError;
        const url=client.storage.from("announcements").getPublicUrl(path).data.publicUrl;
        let iconUrl="";
        if(iconFile){
          if(!["image/png","image/jpeg","image/webp"].includes(iconFile.type))throw new Error("Track icon must be PNG, JPG, or WebP.");
          if(iconFile.size>5*1024*1024)throw new Error("Track icon must be 5 MB or smaller.");
          stage("Uploading track icon...");
          const iconExt=(iconFile.name.split(".").pop()||"png").toLowerCase(),iconPath="site-audio-icons/"+Date.now()+"-cover."+iconExt;
          const {error:iconError}=await withTimeout(client.storage.from("announcements").upload(iconPath,iconFile,{upsert:false,contentType:iconFile.type}),60000,"Track icon upload");
          if(iconError)throw iconError;
          iconUrl=client.storage.from("announcements").getPublicUrl(iconPath).data.publicUrl;
        }else{
          const {data:existing}=await client.from("site_settings").select("setting_value").eq("setting_key","music_track_icon_url").maybeSingle();
          iconUrl=existing?.setting_value||"";
        }
        const displayTitle=trackTitle||file.name.replace(/\.[^.]+$/,""),displayAuthor=trackAuthor||"Bingus Dingus",stamp=new Date().toISOString();
        stage("Saving audio settings...");
        const {error:saveError}=await withTimeout(client.from("site_settings").upsert([
          {setting_key:"music_audio_url",setting_value:url,updated_at:stamp},
          {setting_key:"music_audio_name",setting_value:file.name,updated_at:stamp},
          {setting_key:"music_track_title",setting_value:displayTitle,updated_at:stamp},
          {setting_key:"music_track_author",setting_value:displayAuthor,updated_at:stamp},
          {setting_key:"music_track_icon_url",setting_value:iconUrl,updated_at:stamp}
        ],{onConflict:"setting_key"}),30000,"Saving audio settings");
        if(saveError)throw saveError;
        renderAudioFile(url,displayTitle,displayAuthor,iconUrl);
        document.getElementById("siteAudioFile").value="";document.getElementById("musicTrackIcon").value="";
        stage("Audio and track details saved.");
      }catch(error){
        console.error("Could not upload site audio:",error);
        if(musicAdminStatus)musicAdminStatus.textContent="Upload failed: "+(error.message||"check storage permissions and try again.");
      }finally{if(stageTimer)clearInterval(stageTimer);button.disabled=false;}
    });
    document.getElementById("removeMusicBtn").addEventListener("click",async()=>{
      const button=document.getElementById("removeMusicBtn");
      button.disabled=true;
      if(musicAdminStatus)musicAdminStatus.textContent="Removing audio...";
      try{
        const client=await initializeAdminSdk();
        if(!client)throw new Error("Admin connection is unavailable.");
        const {error}=await client.from("site_settings").upsert([
          {setting_key:"music_audio_url",setting_value:"",updated_at:new Date().toISOString()},
          {setting_key:"music_audio_name",setting_value:"",updated_at:new Date().toISOString()},
          {setting_key:"music_track_title",setting_value:"",updated_at:new Date().toISOString()},
          {setting_key:"music_track_author",setting_value:"",updated_at:new Date().toISOString()},
          {setting_key:"music_track_icon_url",setting_value:"",updated_at:new Date().toISOString()}
        ],{onConflict:"setting_key"});
        if(error)throw error;
        renderAudioFile("","","","");
        if(musicAdminStatus)musicAdminStatus.textContent="Site audio removed.";
      }catch(error){if(musicAdminStatus)musicAdminStatus.textContent="Could not remove audio: "+(error.message||"check admin permissions.");}
      finally{button.disabled=false;}
    });
    loadMusicSettings();
    let activityStartedAt = null;
    let activityTimer = null;
    function updateActivityElapsed(){
      const el=document.getElementById("discordActivity");
      if(!activityStartedAt||!el.dataset.baseText)return;
      const seconds=Math.max(0,Math.floor((Date.now()-activityStartedAt)/1000));
      const hours=Math.floor(seconds/3600),minutes=Math.floor((seconds%3600)/60);
      el.textContent=el.dataset.baseText+" · "+(hours?hours+"h "+minutes+"m":minutes+"m");
    }
    let discordStatusSince=null;
    let discordStatusValue="";
    function renderDiscordPresence(data) {
      const name = document.getElementById("discordName");
      const statusText = document.getElementById("discordStatus");
      const activityText = document.getElementById("discordActivity");
      const avatar = document.getElementById("discordAvatar");
      const statusDot = document.getElementById("discordStatusDot");
        const user = data.discord_user || {};
        name.textContent = user.global_name || user.display_name || user.username || "Discord user";
        if (user.avatar) {
          const format = user.avatar.startsWith("a_") ? "gif" : "png";
          avatar.src = "https://cdn.discordapp.com/avatars/" + DISCORD_USER_ID + "/" + user.avatar + "." + format + "?size=256";
        } else {
          const defaultIndex = user.discriminator && user.discriminator !== "0"
            ? Number(user.discriminator) % 5
            : Number((BigInt(DISCORD_USER_ID) >> 22n) % 6n);
          avatar.src = "https://cdn.discordapp.com/embed/avatars/" + defaultIndex + ".png";
        }
        const status = data.discord_status || "offline";
        statusDot.className = "discord-status-dot " + (["online","idle","dnd"].includes(status) ? status : "offline");
        const labels = { online: "Online", idle: "Idle", dnd: "Do Not Disturb", offline: "Offline" };
        statusText.textContent = labels[status] || "Offline";
        if(status!==discordStatusValue){discordStatusValue=status;discordStatusSince=["online","idle","dnd"].includes(status)?Date.now():null;}
        if(discordStatusSince){const mins=Math.floor((Date.now()-discordStatusSince)/60000);statusText.textContent+=" · "+(mins<60?mins+"m":Math.floor(mins/60)+"h "+mins%60+"m");}
        const game = (data.activities || []).find(item => item.type === 0);
        const custom = (data.activities || []).find(item =>
          item.type === 4 && item.state &&
          !/thinking about what to do|tharatiopointvr/i.test(item.state)
        );
        if(activityTimer)clearInterval(activityTimer);
        activityStartedAt=null;
        if (game) {
          activityText.dataset.baseText = "Playing " + game.name + (game.details ? " · " + game.details : "") + (game.state ? " · " + game.state : "");
          activityStartedAt=game.timestamps&&game.timestamps.start?Number(game.timestamps.start):null;
        } else if (data.listening_to_spotify && data.spotify) {
          activityText.dataset.baseText = "Listening to " + data.spotify.song + " by " + data.spotify.artist;
          activityStartedAt=data.spotify.timestamps&&data.spotify.timestamps.start?Number(data.spotify.timestamps.start):null;
        } else if (custom) {
          activityText.dataset.baseText = custom.state;
        } else {
          activityText.dataset.baseText = "No activity";
        }
        activityText.textContent=activityText.dataset.baseText;
        if(activityStartedAt){updateActivityElapsed();activityTimer=setInterval(updateActivityElapsed,30000);}
    }

    async function updateDiscordProfile() {
      try {
        const response = await fetch("https://api.lanyard.rest/v1/users/" + DISCORD_USER_ID, { cache: "no-store" });
        if (!response.ok) throw new Error("Discord presence unavailable");
        const result = await response.json();
        if (!result.success || !result.data) throw new Error("Discord presence unavailable");
        renderDiscordPresence(result.data);
      } catch (error) {
        document.getElementById("discordName").textContent = "Discord profile";
        document.getElementById("discordStatus").textContent = "Presence unavailable";
        document.getElementById("discordActivity").textContent = "Join the Lanyard Discord server and enable presence sharing to show live status and activity.";
        document.getElementById("discordStatusDot").className = "discord-status-dot offline";
        document.getElementById("discordLink").href = "https://discord.com/users/" + DISCORD_USER_ID;
      }
    }

    // Load once over REST, then keep the profile synchronized through Lanyard's WebSocket.
    updateDiscordProfile();

    let lanyardSocket = null;
    let lanyardHeartbeat = null;
    let lanyardReconnect = null;
    let lanyardStopped = false;

    function stopLanyardTimers() {
      if (lanyardHeartbeat) clearInterval(lanyardHeartbeat);
      if (lanyardReconnect) clearTimeout(lanyardReconnect);
      lanyardHeartbeat = null;
      lanyardReconnect = null;
    }

    function connectLanyard() {
      if (lanyardStopped) return;
      stopLanyardTimers();

      try {
        lanyardSocket = new WebSocket("wss://api.lanyard.rest/socket");
      } catch (error) {
        lanyardReconnect = setTimeout(connectLanyard, 5000);
        return;
      }

      lanyardSocket.addEventListener("message", (event) => {
        let packet;
        try { packet = JSON.parse(event.data); } catch { return; }

        // Lanyard OP 1: server hello; begin heartbeat and identify this user.
        if (packet.op === 1) {
          const interval = Number(packet.d && packet.d.heartbeat_interval) || 30000;
          if (lanyardHeartbeat) clearInterval(lanyardHeartbeat);
          lanyardHeartbeat = setInterval(() => {
            if (lanyardSocket && lanyardSocket.readyState === WebSocket.OPEN) {
              lanyardSocket.send(JSON.stringify({ op: 3 }));
            }
          }, interval);
          lanyardSocket.send(JSON.stringify({
            op: 2,
            d: { subscribe_to_id: DISCORD_USER_ID }
          }));
          return;
        }

        // Lanyard OP 0: initial presence or a live presence update.
        if (packet.op === 0 && packet.d) {
          renderDiscordPresence(packet.d);
        }
      });

      lanyardSocket.addEventListener("close", () => {
        stopLanyardTimers();
        if (!lanyardStopped) lanyardReconnect = setTimeout(connectLanyard, 5000);
      });

      lanyardSocket.addEventListener("error", () => {
        try { lanyardSocket.close(); } catch {}
      });
    }

    // Reconnect automatically if the browser restores the tab after being suspended.
    connectLanyard();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && (!lanyardSocket || lanyardSocket.readyState > WebSocket.OPEN)) {
        connectLanyard();
      }
    });
    window.addEventListener("beforeunload", () => {
      lanyardStopped = true;
      stopLanyardTimers();
      if (lanyardSocket) lanyardSocket.close();
    });

    const posts = document.getElementById("posts");
    const adminArea = document.getElementById("adminArea");
    const loginPanel = document.getElementById("loginPanel");
    const dashboard = document.getElementById("dashboard");
    const loginStatus = document.getElementById("loginStatus");
    const postStatus = document.getElementById("postStatus");

    let supabase = null;
    let announcementChannel = null;
    const ANNOUNCEMENTS_PER_PAGE=8;
    let announcementPage=0;
    let announcementHasMore=true;
    let announcementLoading=false;
    let adminSdkPromise = null;

    async function initializeAdminSdk() {
      if (supabase) return supabase;
      if (adminSdkPromise) return adminSdkPromise;

      adminSdkPromise = import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")
        .then((supabaseModule) => {
          if (typeof supabaseModule.createClient !== "function") {
            throw new Error("The Supabase module loaded, but createClient was missing.");
          }

          supabase = supabaseModule.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true
            }
          });

          supabase.auth.getSession().then(({ data }) => {
            if (data.session) checkAdmin(data.session);
          }).catch(error => console.error("Could not restore admin session:", error));

          supabase.auth.onAuthStateChange((_event, session) => {
            if (session) checkAdmin(session);
            else {
              isSiteAdmin = false;
              stuffUploadPanel.classList.add("hidden");
              loginPanel.classList.remove("hidden");
              dashboard.classList.add("hidden");
            }
          });

          return supabase;
        })
        .catch((error) => {
          adminSdkPromise = null;
          console.error("Supabase module import failed:", error);
          throw new Error("Could not load Supabase for admin login: " + (error.message || "unknown error"));
        });

      return adminSdkPromise;
    }

    function setStatus(element, message) {
      element.textContent = message;
    }

    function showLogin() {
      adminArea.classList.remove("hidden");
      loginPanel.classList.remove("hidden");
      dashboard.classList.add("hidden");
    }

    function hideAdmin() {
      adminArea.classList.add("hidden");
    }

    async function checkAdmin(session) {
      if (!session) {
        loginPanel.classList.remove("hidden");
        dashboard.classList.add("hidden");
        return;
      }

      const { data, error } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (error || !data) {
        await supabase.auth.signOut();
        isSiteAdmin = false;
        stuffUploadPanel.classList.add("hidden");
        loginPanel.classList.remove("hidden");
        dashboard.classList.add("hidden");
        setStatus(loginStatus, "This account is not an administrator.");
        return;
      }

      loginPanel.classList.add("hidden");
      dashboard.classList.remove("hidden");
      isSiteAdmin = true;
      loadAdminPosts();
      loadAdminPolls();
      loadVisitorBans();
      loadMusicSettingsIntoAdmin();
      loadSocialLinksIntoAdmin();
      loadProfileBackgroundIntoAdmin();
      loadAnalytics();
      loadExtraAdminTools();
      loadAdminSuggestions();
      stuffUploadPanel.classList.remove("hidden");
      stuffLoaded=false;
      if(!document.getElementById("stuffTabPanel").hidden)loadStuffFiles(true);
      const statusInput=document.getElementById("statusMessage");
      fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.status_message&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY}}).then(r=>r.json()).then(rows=>statusInput.value=rows[0]?.setting_value||"").catch(()=>{});
    }


    (() => {
      const gate=document.getElementById("bdEnterGate");
      const subtitle=document.getElementById("bdEnterSubtitle");
      const settingInput=document.getElementById("entrySubtitleSetting");
      if(!gate)return;
      const enter=()=>{
        if(document.body.classList.contains("bd-entered"))return;
        document.body.classList.add("bd-entered");
        gate.classList.add("is-leaving");
        window.setTimeout(()=>gate.remove(),650);
      };
      gate.addEventListener("click",enter);
      gate.addEventListener("keydown",event=>{
        if(event.key==="Enter"||event.key===" "){event.preventDefault();enter();}
      });
      const loadSubtitle=async()=>{
        try{
          const response=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.entry_subtitle&select=setting_value&limit=1",{
            headers:{apikey:SUPABASE_ANON_KEY,Accept:"application/json"},cache:"no-store"
          });
          if(!response.ok)return;
          const rows=await response.json();
          const value=rows[0]?.setting_value;
          if(typeof value==="string"&&value.trim()&&subtitle)subtitle.textContent=value.trim().slice(0,100);
          if(settingInput)settingInput.value=typeof value==="string"?value:"stay a while, it’s raining";
        }catch(error){console.warn("Could not load entry subtitle:",error);}
      };
      loadSubtitle();
      const saveButton=document.getElementById("saveEntrySubtitleBtn");
      const saveStatus=document.getElementById("entrySubtitleStatus");
      if(saveButton&&settingInput){
        saveButton.addEventListener("click",async()=>{
          const value=settingInput.value.trim().slice(0,100);
          saveButton.disabled=true;
          if(saveStatus)saveStatus.textContent="Saving...";
          try{
            const client=await initializeAdminSdk();
            if(!client)throw new Error("Admin connection is unavailable.");
            const {error}=await client.from("site_settings").upsert(
              {setting_key:"entry_subtitle",setting_value:value},
              {onConflict:"setting_key"}
            );
            if(error)throw error;
            if(subtitle)subtitle.textContent=value;
            if(saveStatus)saveStatus.textContent="Entry subtitle saved.";
          }catch(error){
            console.warn("Could not save entry subtitle:",error);
            if(saveStatus)saveStatus.textContent="Could not save entry subtitle. Check admin permissions.";
          }finally{saveButton.disabled=false;}
        });
      }
    })();


    (() => {
      const targets=[document.querySelector(".discord-card")].filter(Boolean);
      if(!targets.length)return;
      let tx=0,ty=0,x=0,y=0,raf=0;
      function animate(){
        x+=(tx-x)*.16;y+=(ty-y)*.16;
        targets.forEach(el=>{el.style.setProperty("--pointer-x",x.toFixed(2)+"px");el.style.setProperty("--pointer-y",y.toFixed(2)+"px");el.style.setProperty("--pointer-tilt-x",(x/28*6).toFixed(2)+"deg");el.style.setProperty("--pointer-tilt-y",(-y/28*6).toFixed(2)+"deg");});
        if(Math.abs(tx-x)>.08||Math.abs(ty-y)>.08)raf=requestAnimationFrame(animate);else raf=0;
      }
      function move(e){
        const card=targets[0];
        const rect=card.getBoundingClientRect();
        const cx=rect.left+rect.width/2;
        const cy=rect.top+rect.height/2;
        const dx=e.clientX-cx;
        const dy=e.clientY-cy;
        const nearestX=Math.max(rect.left,Math.min(e.clientX,rect.right));
        const nearestY=Math.max(rect.top,Math.min(e.clientY,rect.bottom));
        const distance=Math.hypot(e.clientX-nearestX,e.clientY-nearestY);
        const range=170;
        if(distance>range){
          tx=0;ty=0;
        }else{
          const strength=1-(distance/range);
          tx=Math.max(-1,Math.min(1,dx/Math.max(1,rect.width*.8)))*18*strength;
          ty=Math.max(-1,Math.min(1,dy/Math.max(1,rect.height*.8)))*18*strength;
        }
        if(!raf)raf=requestAnimationFrame(animate);
      }
      function reset(){tx=0;ty=0;if(!raf)raf=requestAnimationFrame(animate);}
      window.addEventListener("pointermove",move,{passive:true});
      document.addEventListener("pointermove",move,{passive:true});
      window.addEventListener("pointerleave",reset,{passive:true});
      window.addEventListener("blur",reset);
    })();
    document.body.classList.add("custom-cursor");
    (() => {
      const cursor=document.getElementById("customCursor");
      let targetX=innerWidth/2,targetY=innerHeight/2,currentX=targetX,currentY=targetY,frame=0;
      function animateCursor(){
        frame=0;currentX+=(targetX-currentX)*0.28;currentY+=(targetY-currentY)*0.28;
        cursor.style.left=currentX+"px";cursor.style.top=currentY+"px";
        if(Math.abs(targetX-currentX)>0.15||Math.abs(targetY-currentY)>0.15)frame=requestAnimationFrame(animateCursor);
      }
      document.addEventListener("pointermove",e=>{
        targetX=e.clientX;targetY=e.clientY;
        if(!frame)frame=requestAnimationFrame(animateCursor);
      },{passive:true});
      document.addEventListener("pointerleave",()=>{cursor.style.display="none";});
      document.addEventListener("pointerenter",()=>{cursor.style.display="block";});
    })();

    async function refreshVisitorCount(){
      const output=document.getElementById("visitorCount");
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/page_visits?select=visitor_id",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!response.ok)throw new Error("Visitor count request failed: "+response.status);
        const rows=await response.json();
        output.textContent=new Set(rows.map(row=>row.visitor_id).filter(Boolean)).size.toLocaleString();
      }catch(error){output.textContent="—";console.warn("Visitor counter unavailable:",error);}
    }
    async function trackVisit(){
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/page_visits",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({visitor_id:visitorId})});
        if(!response.ok)throw new Error("Visit record request failed: "+response.status);
      }catch(error){console.warn("Could not record visit:",error);}
      await refreshVisitorCount();
    }
    // Record a visit once per tab session, but always load the current total.
    const visitSessionKey="bd_visit_recorded";
    if(!sessionStorage.getItem(visitSessionKey)){
      sessionStorage.setItem(visitSessionKey,"1");
      trackVisit();
    }else{
      refreshVisitorCount();
    }

    // Online member presence: each browser refreshes its heartbeat, and stale
    // heartbeats expire from the count automatically.
    async function updateOnlineMembers() {
      const count = document.getElementById("liveMemberCount");
      try {
        const heartbeat = await fetch(SUPABASE_URL + "/rest/v1/online_members?on_conflict=visitor_id", {
          method: "POST",
          headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ visitor_id: visitorId, last_seen: new Date().toISOString() }),
          cache: "no-store"
        });
        if (!heartbeat.ok) throw new Error("Online member table is not configured");
        const cutoff = new Date(Date.now() - 75000).toISOString();
        const response = await fetch(SUPABASE_URL + "/rest/v1/online_members?select=visitor_id&last_seen=gt." + encodeURIComponent(cutoff), {
          headers: { apikey: SUPABASE_ANON_KEY, Accept: "application/json" },
          cache: "no-store"
        });
        if (!response.ok) throw new Error("Could not read online members");
        const members = await response.json();
        count.textContent = members.length.toLocaleString();
      } catch (error) {
        count.textContent = "—";
        console.warn("Live member count unavailable:", error);
      }
    }
    updateOnlineMembers();
    const onlineHeartbeatTimer=setInterval(()=>{
      if(!document.hidden)updateOnlineMembers();
    },30000);
    document.addEventListener("visibilitychange",()=>{
      if(!document.hidden)updateOnlineMembers();
    });

    async function loadSocialLinks(){
      const settings=["social_github","social_youtube","social_tiktok","social_spotify"];
      const icons={
        social_github:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.1c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15 1 .1.76 2.45 3.73 1.74.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.11-1.45 3.05-1.15 3.05-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.29-2.61 5.23-5.1 5.51.4.35.75 1.03.75 2.08v3.08c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/></svg>',
        social_youtube:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.12C19.55 3.56 12 3.56 12 3.56s-7.55 0-9.4.52A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.12c1.85.52 9.4.52 9.4.52s7.55 0 9.4-.52a3 3 0 0 0 2.1-2.12A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.55 15.56V8.44L15.82 12l-6.27 3.56Z"/></svg>',
        social_tiktok:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.55v13.67a2.9 2.9 0 0 1-2.9 2.74 2.9 2.9 0 1 1 2.9-2.9c0-.2-.02-.4-.05-.6V11.3a6.47 6.47 0 1 0 3.6 5.8V9.94a8.36 8.36 0 0 0 4.9 1.57V7.96a4.85 4.85 0 0 1-1.13-.27Z"/></svg>',
        social_spotify:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C5.372 0 0 5.372 0 12s5.372 12 12 12 12-5.372 12-12S18.628 0 12 0Zm5.503 17.316a.75.75 0 0 1-1.032.249c-2.827-1.728-6.386-2.119-10.581-1.161a.75.75 0 1 1-.334-1.462c4.589-1.047 8.525-.597 11.698 1.342.36.22.472.69.249 1.032Zm1.47-3.27a.938.938 0 0 1-1.29.309c-3.236-1.99-8.17-2.566-11.994-1.404a.938.938 0 1 1-.545-1.794c4.371-1.326 9.8-.684 13.52 1.6.44.27.579.85.309 1.289Zm.126-3.405C15.218 8.28 8.795 8.068 5.075 9.196a1.125 1.125 0 1 1-.653-2.153c4.27-1.296 11.37-1.046 15.858 1.618a1.125 1.125 0 0 1-1.181 1.98Z"/></svg>'
      };
      const wrap=document.getElementById("socialLinks");
      try{
        const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=in.("+settings.join(",")+")&select=setting_key,setting_value",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!r.ok)return;
        const rows=await r.json();wrap.innerHTML="";
        settings.forEach(key=>{
          const value=rows.find(row=>row.setting_key===key)?.setting_value||(key==="social_youtube"?"https://www.youtube.com/@63FDD":key==="social_spotify"?"https://open.spotify.com/user/31dwrw5gzzmfxacmjk4nri4vhm6i":"");
          if(!value)return;
          try{
            const url=new URL(value);
            if(url.protocol!=="https:"||!["github.com","www.github.com","youtube.com","www.youtube.com","m.youtube.com","tiktok.com","www.tiktok.com","open.spotify.com"].includes(url.hostname))return;
            const a=document.createElement("a");a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label",key.replace("social_",""));a.title=key.replace("social_","");a.innerHTML=icons[key];wrap.append(a);
          }catch(e){}
        });
      }catch(e){console.warn("Could not load social links:",e);}
    }
    loadSocialLinks();

    function applyProfileBackground(url){
      const value=typeof url==="string"?url.trim():"";
      const existingVideo=document.getElementById("profileBackgroundVideo");
      if(existingVideo)existingVideo.remove();
      if(value){
        try{
          const parsed=new URL(value);
          if(parsed.protocol!=="https:"||parsed.hostname!=="rpihduffjazxxgzaalvd.supabase.co")return;
          const isVideo=/\.mp4$/i.test(parsed.pathname);
          if(isVideo){
            document.documentElement.style.removeProperty("--profile-background");
            const video=document.createElement("video");
            video.id="profileBackgroundVideo";
            video.src=parsed.href;
            video.autoplay=true;
            video.muted=true;
            video.loop=true;
            video.playsInline=true;
            video.setAttribute("aria-hidden","true");
            Object.assign(video.style,{position:"fixed",inset:"0",width:"100%",height:"100%",objectFit:"cover",zIndex:"-1",pointerEvents:"none"});
            document.documentElement.style.backgroundColor="#101010";
            document.body.style.backgroundColor="transparent";
            document.body.prepend(video);
            video.play().catch(()=>{});
          }else{
            document.documentElement.style.setProperty("--profile-background",'url("'+parsed.href+'")');
            document.body.style.removeProperty("background-color");
          }
          document.body.classList.add("has-profile-background");
        }catch(e){console.warn("Invalid profile background URL:",e);}
      }else{
        document.documentElement.style.removeProperty("--profile-background");
        document.documentElement.style.removeProperty("background-color");
        document.body.style.removeProperty("background-color");
        document.body.classList.remove("has-profile-background");
      }
    }

    async function loadProfileBackground(){
      try{
        const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.profile_background_url&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!r.ok)return;
        const rows=await r.json();
        applyProfileBackground(rows[0]?.setting_value||"");
      }catch(e){console.warn("Could not load profile background:",e);}
    }

    async function loadProfileBackgroundIntoAdmin(){
      if(!supabase)return;
      const {data,error}=await supabase.from("site_settings").select("setting_value").eq("setting_key","profile_background_url").maybeSingle();
      if(error){console.warn("Could not load current background:",error);return;}
      if(data?.setting_value){
        applyProfileBackground(data.setting_value);
      }else{
      }
    }

    document.getElementById("uploadProfileBackgroundBtn").addEventListener("click",async()=>{
      const file=document.getElementById("profileBackgroundFile").files[0];
      const button=document.getElementById("uploadProfileBackgroundBtn");
      if(!supabase){console.warn("Log in first.");return;}
      if(!file)return;
      const name=file.name.toLowerCase();
      const isPng=file.type==="image/png"||name.endsWith(".png");
      const isGif=file.type==="image/gif"||name.endsWith(".gif");
      const isMp4=file.type==="video/mp4"||name.endsWith(".mp4");
      if(!isPng&&!isGif&&!isMp4){console.warn("Choose a PNG, GIF, or MP4 file.");return;}
      if((isPng||isGif)&&file.size>25*1024*1024){console.warn("Images and GIFs must be 25 MB or smaller.");return;}
      if(isMp4&&file.size>100*1024*1024){console.warn("MP4 videos must be 100 MB or smaller.");return;}
      button.disabled=true;
      try{
        const extension=isMp4?"mp4":isGif?"gif":"png";
        const contentType=isMp4?"video/mp4":isGif?"image/gif":"image/png";
        const path="site-backgrounds/"+crypto.randomUUID()+"."+extension;
        const {error:uploadError}=await supabase.storage.from("announcements").upload(path,file,{upsert:false,contentType});
        if(uploadError)throw uploadError;
        const publicUrl=supabase.storage.from("announcements").getPublicUrl(path).data.publicUrl;
        const {error:saveError}=await supabase.from("site_settings").upsert({setting_key:"profile_background_url",setting_value:publicUrl,updated_at:new Date().toISOString()},{onConflict:"setting_key"});
        if(saveError)throw saveError;
        applyProfileBackground(publicUrl);
        document.getElementById("profileBackgroundFile").value="";
      }catch(error){console.warn("Could not upload background:",error);}
      finally{button.disabled=false;}
    });

    document.getElementById("removeProfileBackgroundBtn").addEventListener("click",async()=>{
      if(!supabase){out.textContent="Log in first.";return;}
      const {error}=await supabase.from("site_settings").upsert({setting_key:"profile_background_url",setting_value:"",updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      if(error){console.warn("Could not remove background:",error);return;}
      applyProfileBackground("");
    });

    loadProfileBackground();

    async function loadSocialLinksIntoAdmin(){
      if(!supabase)return;
      const keys=["social_github","social_youtube","social_tiktok","social_spotify"];
      const ids=["githubUrl","youtubeUrl","tiktokUrl","spotifyProfileUrl"];
      const {data,error}=await supabase.from("site_settings").select("setting_key,setting_value").in("setting_key",keys);
      if(error)return;
      ids.forEach((id,index)=>{const row=(data||[]).find(item=>item.setting_key===keys[index]);document.getElementById(id).value=row?.setting_value||(keys[index]==="social_youtube"?"https://www.youtube.com/@63FDD":keys[index]==="social_spotify"?"https://open.spotify.com/user/31dwrw5gzzmfxacmjk4nri4vhm6i":"");});
    }
    document.getElementById("saveSocialsBtn").addEventListener("click",async()=>{
      if(!supabase)return;
      const fields=[["social_github","githubUrl","github.com"],["social_youtube","youtubeUrl","youtube.com"],["social_tiktok","tiktokUrl","tiktok.com"],["social_spotify","spotifyProfileUrl","open.spotify.com"]];
      const values=[];
      for(const [key,id,host] of fields){
        const raw=document.getElementById(id).value.trim();
        if(!raw){values.push({setting_key:key,setting_value:"",updated_at:new Date().toISOString()});continue;}
        try{const u=new URL(raw);if(u.protocol!=="https:"||!(u.hostname===host||u.hostname==="www."+host)){throw new Error();}values.push({setting_key:key,setting_value:u.href,updated_at:new Date().toISOString()});}
        catch(e){document.getElementById("socialsStatus").textContent="Enter a valid HTTPS "+host+" link.";return;}
      }
      const {error}=await supabase.from("site_settings").upsert(values,{onConflict:"setting_key"});
      document.getElementById("socialsStatus").textContent=error?"Could not save: "+error.message:"Social links updated.";
      if(!error)loadSocialLinks();
    });

    async function loadSiteStatus(){
      try{const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.status_message&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});if(r.ok){const rows=await r.json();document.getElementById("siteStatus").textContent=rows[0]?.setting_value||"";}}
      catch(e){}
    }
    loadSiteStatus();
    async function refreshMaintenanceMode(){try{const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.maintenance_mode&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});if(!r.ok)return;const rows=await r.json();const active=rows[0]?.setting_value==="true";maintenanceNotice.classList.toggle("hidden",!active);posts.classList.toggle("hidden",active);}catch(e){}}
    refreshMaintenanceMode();
    document.getElementById("saveStatusBtn").addEventListener("click",async()=>{
      const value=document.getElementById("statusMessage").value.trim();const out=document.getElementById("statusSaveResult");
      if(!supabase){out.textContent="Log in first.";return;}
      const {error}=await supabase.from("site_settings").upsert({setting_key:"status_message",setting_value:value,updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      out.textContent=error?"Could not save: "+error.message:"Status updated.";if(!error)loadSiteStatus();
    });

    async function loadAnalytics(){
      const panel=document.getElementById("activityDashboard")||document.getElementById("analyticsPanel");
      if(!panel)return;
      if(!supabase){panel.textContent="Dashboard unavailable: admin connection is not ready.";return;}
      panel.textContent="Loading dashboard...";
      const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("Supabase request timed out after 15 seconds. Check the Supabase project and network connection.")),15000));
      try{
        const results=await Promise.race([Promise.all([
          supabase.from("page_visits").select("visitor_id,created_at"),
          supabase.from("announcements").select("id",{count:"exact",head:true}),
          supabase.from("announcement_views").select("id",{count:"exact",head:true}),
          supabase.from("announcement_comments").select("id",{count:"exact",head:true}),
          supabase.from("announcement_comment_reports").select("id",{count:"exact",head:true})
        ]),timeout]);
        const [visits,posts,views,comments,reports]=results;
        if(visits.error)throw visits.error;
        const rows=visits.data||[];
        const unique=new Set(rows.map(x=>x.visitor_id)).size;
        const today=rows.filter(x=>new Date(x.created_at)>new Date(Date.now()-86400000)).length;
        panel.replaceChildren();
        [["Unique visitors",unique],["Visits (24h)",today],["Announcements",posts.error?"—":posts.count??0],["Announcement views",views.error?"—":views.count??0],["Comments",comments.error?"—":comments.count??0],["Open reports",reports.error?"—":reports.count??0]].forEach(([label,value])=>{
          const m=document.createElement("div");m.className="metric";m.textContent=label;
          const n=document.createElement("strong");n.textContent=value;m.append(n);panel.append(m);
        });
      }catch(e){
        panel.textContent="Dashboard error: "+(e.message||"Unknown error");
        console.warn("Activity dashboard failed:",e);
      }
    }

    function renderAnnouncementText(value){
      const escaped=String(value).replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
      return escaped.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*(.+?)\*/g,"<em>$1</em>").replace(/\[(.{1,120})\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\n/g,"<br>");
    }
    async function recordAnnouncementView(id){
      try{await fetch(SUPABASE_URL+"/rest/v1/announcement_views?on_conflict=announcement_id,visitor_id",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify({announcement_id:String(id),visitor_id:visitorId})});
      const r=await fetch(SUPABASE_URL+"/rest/v1/rpc/get_announcement_view_count",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:JSON.stringify({p_announcement_id:String(id)}),cache:"no-store"});if(!r.ok)return null;return Number(await r.json());}catch(e){return null;}
    }
    const catBounceSounds=Array.from({length:10},()=>{const audio=new Audio("/assets/cat-bounce.mp3");audio.preload="auto";return audio;});
    let catBounceSoundIndex=0,catBounceSoundUnlocked=false;
    const unlockCatBounceSound=()=>{catBounceSoundUnlocked=true;};
    document.addEventListener("pointerdown",unlockCatBounceSound,{once:true});
    document.addEventListener("keydown",unlockCatBounceSound,{once:true});
    function playCatBounceSound(){
      if(!catBounceSoundUnlocked)return;
      const audio=catBounceSounds[catBounceSoundIndex++%catBounceSounds.length];
      try{audio.currentTime=0;const playback=audio.play();if(playback)playback.catch(()=>{});}catch(e){}
    }

    const EVENT_SETTING_KEY="site_event";
    let activeSiteEvents=new Set();
    let activeBouncingCatsId=null;
    let bouncingCatsLayer=null;
    let bouncingCatsFrame=null;
    let bouncingCatsExpiryTimer=null;
    let activeBouncingCatsExpiresAt=null;
    function clearBouncingCats(){
      if(bouncingCatsExpiryTimer)clearTimeout(bouncingCatsExpiryTimer);
      bouncingCatsExpiryTimer=null;
      if(bouncingCatsFrame)cancelAnimationFrame(bouncingCatsFrame);
      bouncingCatsFrame=null;
      if(bouncingCatsLayer){if(bouncingCatsLayer._resizeHandler)window.removeEventListener("resize",bouncingCatsLayer._resizeHandler);bouncingCatsLayer.remove();}
      bouncingCatsLayer=null;
    }
    function applySiteEvent(raw){
      let event={events:[]};
      try{event=typeof raw==="string"?JSON.parse(raw):raw||event;}catch(e){}
      const rawModes=Array.isArray(event?.events)?event.events:(event?.mode&&event.mode!=="off"?[event.mode]:[]);
      let modes=rawModes.map(mode=>mode==="tornado"?"bouncing-cats":mode);
      activeBouncingCatsExpiresAt=Number(event?.expiresAt)||null;
      if(modes.includes("bouncing-cats")&&activeBouncingCatsExpiresAt){
        const remaining=activeBouncingCatsExpiresAt-Date.now();
        if(remaining<=0){modes=modes.filter(mode=>mode!=="bouncing-cats");activeBouncingCatsExpiresAt=null;}
        else bouncingCatsExpiryTimer=setTimeout(()=>{
          const remainingModes=[...activeSiteEvents].filter(mode=>mode!=="bouncing-cats");
          applySiteEvent({...event,events:remainingModes,expiresAt:null});
        },remaining);
      }
      activeSiteEvents=new Set(modes.filter(mode=>mode==="rainbow"||mode==="bouncing-cats"));
      const countInput=document.getElementById("bouncingCatsCount");
      if(countInput&&Number.isFinite(Number(event.count)))countInput.value=String(Math.max(1,Math.min(10000,Number(event.count))));
      document.body.classList.toggle("rainbow-event",activeSiteEvents.has("rainbow"));
      document.documentElement.classList.toggle("rainbow-event",activeSiteEvents.has("rainbow"));
      if(activeSiteEvents.has("bouncing-cats")){
        const eventId=String(event.id||"legacy-bouncing-cats");
        const requestedCount=Math.max(1,Math.min(10000,Number.parseInt(event.count,10)||72));
        if(bouncingCatsLayer&&bouncingCatsLayer.dataset.eventId===eventId&&Number(bouncingCatsLayer.dataset.count)===requestedCount)return;
        clearBouncingCats();
        activeBouncingCatsId=eventId;
        const canvas=document.createElement("canvas");
        canvas.className="bouncing-cat-cubes";
        canvas.dataset.eventId=eventId;
        canvas.dataset.count=String(requestedCount);
        canvas.setAttribute("aria-hidden","true");
        canvas.style.position="fixed";
        canvas.style.inset="0";
        canvas.style.width="100%";
        canvas.style.height="100%";
        canvas.style.pointerEvents="none";
        canvas.style.zIndex="999";
        bouncingCatsLayer=canvas;
        const ctx=canvas.getContext("2d",{alpha:true});
        const icon=new Image();
        icon.src="/cat-icon.svg?v=bouncing-cats";
        const count=requestedCount;
        const cubes=Array.from({length:count},()=> {
          const size=32+Math.random()*32;
          return {size,x:Math.random()*Math.max(1,innerWidth-size),y:Math.random()*Math.max(1,innerHeight-size),vx:(Math.random()<.5?-1:1)*(1.2+Math.random()*2.4),vy:(Math.random()<.5?-1:1)*(1.2+Math.random()*2.4)};
        });
        document.documentElement.append(canvas);
        let width=0,height=0,lastFrame=0,lastSound=0;
        const resize=()=>{
          width=innerWidth;height=innerHeight;
          canvas.width=Math.max(1,Math.floor(width));
          canvas.height=Math.max(1,Math.floor(height));
        };
        resize();
        canvas._resizeHandler=resize;
        window.addEventListener("resize",resize,{passive:true});
        const bounce=(timestamp)=>{
          if(!bouncingCatsLayer||!activeSiteEvents.has("bouncing-cats"))return;
          bouncingCatsFrame=requestAnimationFrame(bounce);
          if(document.hidden||timestamp-lastFrame<33)return;
          const delta=lastFrame?Math.min(2,(timestamp-lastFrame)/16.67):1;
          lastFrame=timestamp;
          ctx.clearRect(0,0,width,height);
          let bounced=false;
          if(icon.complete&&icon.naturalWidth){
            for(const cube of cubes){
              cube.x+=cube.vx*delta;cube.y+=cube.vy*delta;
              if(cube.x<=0){cube.x=0;cube.vx=Math.abs(cube.vx);bounced=true;}
              else if(cube.x+cube.size>=width){cube.x=Math.max(0,width-cube.size);cube.vx=-Math.abs(cube.vx);bounced=true;}
              if(cube.y<=0){cube.y=0;cube.vy=Math.abs(cube.vy);bounced=true;}
              else if(cube.y+cube.size>=height){cube.y=Math.max(0,height-cube.size);cube.vy=-Math.abs(cube.vy);bounced=true;}
              ctx.drawImage(icon,cube.x,cube.y,cube.size,cube.size);
            }
          }
          if(bounced&&timestamp-lastSound>120){playCatBounceSound();lastSound=timestamp;}
        };
        bouncingCatsFrame=requestAnimationFrame(bounce);
      }else{
        clearBouncingCats();
        activeBouncingCatsId=null;
      }
    }
    async function loadSiteEvent(){
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq."+EVENT_SETTING_KEY+"&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!response.ok)return;
        const rows=await response.json();
        if(rows[0])applySiteEvent(rows[0].setting_value);
      }catch(error){console.warn("Could not load active site event:",error);}
    }
    async function setSiteEvent(mode,enabled){
      if(!supabase||!isSiteAdmin)return;
      const buttonIds=["startRainbowEvent","stopRainbowEvent","startBouncingCatsEvent","stopBouncingCatsEvent"];
      buttonIds.forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=true;});
      const modes=new Set(activeSiteEvents);
      if(enabled){
        modes.add(mode);
        // Starting Rainbow is a clean start; a previously saved cat-cube event
        // must not unexpectedly carry over. Starting cubes afterward still
        // allows both effects to run together.
        if(mode==="rainbow")modes.delete("bouncing-cats");
      }else modes.delete(mode);
      const countInput=document.getElementById("bouncingCatsCount");
      const count=Math.max(1,Math.min(10000,Number.parseInt(countInput?.value,10)||72));
      const expiresAt=modes.has("bouncing-cats")
        ?(mode==="bouncing-cats"&&enabled?Date.now()+10000:activeBouncingCatsExpiresAt)
        :null;
      const event={events:[...modes],count,id:modes.has("bouncing-cats")?(activeBouncingCatsId||crypto.randomUUID()):null,expiresAt};
      const {error}=await supabase.from("site_settings").upsert({setting_key:EVENT_SETTING_KEY,setting_value:JSON.stringify(event),updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      buttonIds.forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=false;});
      const status=document.getElementById("eventStatus");
      if(error){status.textContent="Could not update event: "+error.message;return;}
      applySiteEvent(event);
      status.textContent=event.events.length?("Active events: "+event.events.map(x=>x==="rainbow"?"rainbow":"cat cubes").join(" + ")+"."):"";
    }
    document.getElementById("startRainbowEvent").addEventListener("click",()=>setSiteEvent("rainbow",true));
    document.getElementById("stopRainbowEvent").addEventListener("click",()=>setSiteEvent("rainbow",false));
    document.getElementById("startBouncingCatsEvent").addEventListener("click",()=>{const requested=Math.max(1,Number.parseInt(document.getElementById("bouncingCatsCount")?.value,10)||72);if(requested>2000&&!confirm(`You are about to show ${requested.toLocaleString()} cat cubes. This may significantly slow down browsers. Continue?`))return;setSiteEvent("bouncing-cats",true);});
    document.getElementById("stopBouncingCatsEvent").addEventListener("click",()=>setSiteEvent("bouncing-cats",false));
    loadSiteEvent();

    async function loadExtraAdminTools(){
      if(!supabase||!isSiteAdmin)return;
      const toggle=document.getElementById("maintenanceToggle");
      try{const {data,error}=await supabase.from("site_settings").select("setting_value").eq("setting_key","maintenance_mode").maybeSingle();if(!error)toggle.checked=data?.setting_value==="true";}catch(e){}
      toggle.onchange=async()=>{const {error}=await supabase.from("site_settings").upsert({setting_key:"maintenance_mode",setting_value:String(toggle.checked),updated_at:new Date().toISOString()},{onConflict:"setting_key"});document.getElementById("maintenanceStatus").textContent=error?"Could not update: "+error.message:(toggle.checked?"Maintenance mode enabled.":"Maintenance mode disabled.");if(!error)refreshMaintenanceMode();};
      const eventRow=await supabase.from("site_settings").select("setting_value").eq("setting_key",EVENT_SETTING_KEY).maybeSingle();if(!eventRow.error&&eventRow.data)applySiteEvent(eventRow.data.setting_value);
      const [drafts,scheduled,reports,history]=await Promise.all([
        supabase.from("announcement_drafts").select("*").order("updated_at",{ascending:false}),
        supabase.from("announcements").select("id,title,scheduled_at").not("scheduled_at","is",null).order("scheduled_at"),
        supabase.from("announcement_comment_reports").select("id,comment_id,reason,details,created_at").order("created_at",{ascending:false}).limit(30),
        supabase.from("visitor_ban_history").select("visitor_id,action,reason,changed_at").order("changed_at",{ascending:false}).limit(30)
      ]);
      const show=(id,data,error,format)=>{const el=document.getElementById(id);el.innerHTML="";if(error){el.textContent="";return;}if(!data?.length){el.textContent="Nothing here yet.";return;}data.forEach(item=>{const line=document.createElement("div");line.className="tool-row";line.textContent=format(item);el.append(line);});};
      show("draftList",drafts.data,drafts.error,x=>x.title||"Untitled draft");
      show("scheduleCalendar",scheduled.data,scheduled.error,x=>new Date(x.scheduled_at).toLocaleString()+" — "+x.title);
      show("reportList",reports.data,reports.error,x=>"Comment #"+x.comment_id+" · "+x.reason+" · "+new Date(x.created_at).toLocaleString());
      show("banHistoryList",history.data,history.error,x=>x.action.toUpperCase()+" · "+x.visitor_id+" · "+new Date(x.changed_at).toLocaleString());
    }
    document.getElementById("saveDraftBtn").addEventListener("click",async()=>{
      if(!supabase||!isSiteAdmin){document.getElementById("postStatus").textContent="Log in as admin first.";return;}
      const draft={title:document.getElementById("title").value.trim(),body:document.getElementById("body").value.trim(),category:document.getElementById("announcementCategory").value,scheduled_at:document.getElementById("scheduleAt").value?new Date(document.getElementById("scheduleAt").value).toISOString():null,expires_at:document.getElementById("expiresAt").value?new Date(document.getElementById("expiresAt").value).toISOString():null};
      const {error}=await supabase.from("announcement_drafts").insert(draft);document.getElementById("postStatus").textContent=error?"Could not save draft: "+error.message:"Draft saved.";if(!error)loadExtraAdminTools();
    });
    document.getElementById("loadDraftBtn").addEventListener("click",async()=>{
      if(!supabase||!isSiteAdmin)return;const {data,error}=await supabase.from("announcement_drafts").select("*").order("updated_at",{ascending:false}).limit(1).maybeSingle();if(error||!data){document.getElementById("postStatus").textContent=error?.message||"No saved drafts.";return;}
      document.getElementById("title").value=data.title;document.getElementById("body").value=data.body;document.getElementById("announcementCategory").value=data.category||"General";document.getElementById("scheduleAt").value=data.scheduled_at?new Date(data.scheduled_at).toISOString().slice(0,16):"";document.getElementById("expiresAt").value=data.expires_at?new Date(data.expires_at).toISOString().slice(0,16):"";document.getElementById("postStatus").textContent="Draft loaded.";
    });

    async function loadAnnouncements(append=false) {
      if(announcementLoading)return;
      announcementLoading=true;
      const loadMore=document.getElementById("loadMoreBtn");
      if(!append){announcementPage=0;announcementHasMore=true;posts.innerHTML='<div class="empty">Loading announcements...</div>';}
      loadMore.disabled=true;loadMore.classList.add("hidden");
      try {
        const pageSize=new URLSearchParams(location.search).has("announcement")?1000:ANNOUNCEMENTS_PER_PAGE;
        const from=announcementPage*pageSize;
        const url = SUPABASE_URL +
          "/rest/v1/announcements?select=id,title,body,image_url,media_urls,is_pinned,scheduled_at,expires_at,created_at,category&and=(or(scheduled_at.is.null,scheduled_at.lte." + encodeURIComponent(new Date().toISOString()) + "),or(expires_at.is.null,expires_at.gt." + encodeURIComponent(new Date().toISOString()) + "))" +
          (searchQuery ? "&or=" + encodeURIComponent("(title.ilike.*" + searchQuery.replace(/[(),]/g," ") + "*,body.ilike.*" + searchQuery.replace(/[(),]/g," ") + "*)") : "") +
          (selectedCategory ? "&category=eq." + encodeURIComponent(selectedCategory) : "") +
          "&order=is_pinned.desc,created_at.desc&limit="+pageSize+"&offset="+from+"&apikey=" +
          encodeURIComponent(SUPABASE_ANON_KEY);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);

        let response;
        try {
          response = await fetch(url, {
            method: "GET",
            headers: { "Accept": "application/json" },
            signal: controller.signal,
            cache: "no-store"
          });
        } finally {
          clearTimeout(timeout);
        }

        if (!response.ok) {
          throw new Error("Request failed: " + response.status);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Unexpected response from the announcements service.");
        }

        if (!data.length && !append) {
          posts.innerHTML = '<div class="empty">Nothing announced yet. Check back soon.</div>';
          return;
        }
        announcementHasMore=data.length===pageSize;
        if(!append)posts.innerHTML = "";
        const visibleAnnouncements = data.filter(a => (!searchQuery || (a.title+" "+a.body).toLowerCase().includes(searchQuery)) && (!selectedCategory || (a.category||"General")===selectedCategory));
        const visibleIds = visibleAnnouncements.map(a => a.id);
        let initialReactions = [];
        if (visibleIds.length) {
          try {
            const reactionResponse = await fetch(SUPABASE_URL + "/rest/v1/announcement_reactions?announcement_id=in.(" + visibleIds.map(encodeURIComponent).join(",") + ")&select=announcement_id,visitor_id", { headers: { apikey: SUPABASE_ANON_KEY }, cache: "no-store" });
            if (reactionResponse.ok) initialReactions = await reactionResponse.json();
          } catch (error) { console.warn("Could not load announcement reactions:", error); }
        }

        visibleAnnouncements.forEach((announcement) => {
          const article = document.createElement("article");
          article.className = "post";

          const meta=document.createElement("div");meta.className="post-meta";
          const categoryBadge=document.createElement("span");categoryBadge.className="category-badge";categoryBadge.textContent=announcement.category||"General";meta.append(categoryBadge);
          if(announcement.is_pinned){const badge=document.createElement("span");badge.className="pin-badge";badge.textContent="Pinned";meta.append(badge);}
          const published=document.createElement("time");published.className="post-date";published.dateTime=announcement.created_at;published.textContent=new Date(announcement.created_at).toLocaleDateString();meta.append(published);
          const title=document.createElement("h3");title.textContent=announcement.title;
          const lastSeen=Number(localStorage.getItem("bd_last_seen_at")||0);
          if(lastSeen && new Date(announcement.created_at).getTime()>lastSeen){const badge=document.createElement("span");badge.className="new-badge";badge.textContent="NEW";title.append(badge);}
          const message=document.createElement("p");message.innerHTML=renderAnnouncementText(announcement.body||"");
          article.append(meta,title,message);
          const bookmark=document.createElement("button");bookmark.type="button";bookmark.className="share-btn";const bookmarkKey="bd_bookmarks";const saved=new Set(JSON.parse(localStorage.getItem(bookmarkKey)||"[]").map(String));bookmark.textContent=saved.has(String(announcement.id))?"Saved":"Save";bookmark.setAttribute("aria-label","Save announcement");bookmark.addEventListener("click",()=>{const current=new Set(JSON.parse(localStorage.getItem(bookmarkKey)||"[]").map(String));if(current.has(String(announcement.id))){current.delete(String(announcement.id));bookmark.textContent="Save";}else{current.add(String(announcement.id));bookmark.textContent="Saved";}localStorage.setItem(bookmarkKey,JSON.stringify([...current]));});
          const views=document.createElement("span");views.className="post-stat";views.textContent="Views —";
          recordAnnouncementView(announcement.id).then(count=>{if(count!==null)views.textContent=count+" views";});
          const mediaItems=Array.isArray(announcement.media_urls)&&announcement.media_urls.length
            ? announcement.media_urls
            : (announcement.image_url?[{url:announcement.image_url,type:""}]:[]);
          if(mediaItems.length){
            const grid=document.createElement("div");
            grid.className="media-grid";
            mediaItems.forEach(item=>{
              const mediaUrl=typeof item==="string"?item:item.url;
              const type=typeof item==="object"?(item.type||""):"";
              if(!mediaUrl)return;
              const mediaPath=new URL(mediaUrl,location.href).pathname;
              const path=mediaPath.toLowerCase();
              const fileName=decodeURIComponent(path.split("/").pop()||"download");
              const isAudio=type.startsWith("audio/")||/\.(mp3|wav|m4a|aac|flac|oga|opus)$/.test(path);
              const isVideo=type.startsWith("video/")||/\.(mp4|webm|ogv|mov|m4v|ogg)$/.test(path);
              const isImage=type.startsWith("image/")||/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/.test(path);
              const downloadUrl=new URL(mediaUrl,location.href);
              downloadUrl.searchParams.set("download",fileName);
              if(isAudio||isVideo||isImage){
                const el=document.createElement(isAudio?"audio":isVideo?"video":"img");
                el.src=mediaUrl;
                if(isAudio||isVideo){el.controls=true;el.preload="none";if(isVideo)el.playsInline=true;}
                else{el.alt="Announcement image";el.loading="lazy";el.decoding="async";el.fetchPriority="low";el.style.cursor="zoom-in";el.addEventListener("click",()=>{const d=document.getElementById("imageLightbox");document.getElementById("lightboxImage").src=mediaUrl;d.showModal();});}
                grid.append(el);
              }else{
                const fileLink=document.createElement("a");
                fileLink.className="media-file-link";
                fileLink.href=downloadUrl.href;
                fileLink.textContent="Download "+fileName;
                grid.append(fileLink);
                return;
              }
              const download=document.createElement("a");
              download.className="media-download";
              download.href=downloadUrl.href;
              download.textContent="Download";
              download.setAttribute("aria-label","Download "+fileName);
              grid.append(download);
            });
            article.append(grid);
          }

          const tools=document.createElement("div");tools.className="post-tools";
          const react=document.createElement("button");react.className="reaction-btn visitor-interaction";react.type="button";react.textContent="Like";
          const count=document.createElement("span");count.className="date";count.textContent="Loading likes...";
          async function refreshLikes(){
            try{
              const list=initialReactions.filter(x=>String(x.announcement_id)===String(announcement.id));
              count.textContent="♥ "+list.length;
              react.textContent=list.some(x=>x.visitor_id===visitorId)?"Unlike":"Like";
            }catch(e){count.textContent="";}
          }
          react.addEventListener("click",async()=>{
            react.disabled=true;
            try{
              const check=await fetch(SUPABASE_URL+"/rest/v1/announcement_reactions?announcement_id=eq."+encodeURIComponent(announcement.id)+"&visitor_id=eq."+encodeURIComponent(visitorId),{headers:{apikey:SUPABASE_ANON_KEY}});
              const rows=check.ok?await check.json():[];
              if(rows.length)await fetch(SUPABASE_URL+"/rest/v1/announcement_reactions?announcement_id=eq."+encodeURIComponent(announcement.id)+"&visitor_id=eq."+encodeURIComponent(visitorId),{method:"DELETE",headers:{apikey:SUPABASE_ANON_KEY}});
              else await fetch(SUPABASE_URL+"/rest/v1/announcement_reactions",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({announcement_id:announcement.id,visitor_id:visitorId})});
              initialReactions = initialReactions.filter(x=>!(String(x.announcement_id)===String(announcement.id)&&x.visitor_id===visitorId));
              if(!rows.length) initialReactions.push({announcement_id:announcement.id,visitor_id:visitorId});
              refreshLikes();
            }finally{react.disabled=false;}
          });
          const share=document.createElement("button");share.type="button";share.className="share-btn";share.textContent="Share";
          share.addEventListener("click",async()=>{const u=new URL(location.href);u.searchParams.set("announcement",announcement.id);try{await navigator.clipboard.writeText(u.href);share.textContent="Copied";}catch{share.textContent="Copy unavailable";}setTimeout(()=>share.textContent="Share",1500);});
          tools.append(react,count,share,bookmark,views);article.append(tools);refreshLikes();
          if(visitorBanState.banned){react.classList.add("hidden");const notice=document.createElement("div");notice.className="comment-status visitor-ban-notice";notice.textContent="You are banned from interacting with this website.";tools.append(notice);}
          const comments=document.createElement("section");comments.className="comments";
          const commentsToggle=document.createElement("button");commentsToggle.type="button";commentsToggle.className="action comments-toggle";commentsToggle.textContent="Comments";
          const commentsContent=document.createElement("div");commentsContent.className="comments-content hidden";
          const commentsList=document.createElement("div");commentsList.className="comments-list";
          const commentForm=document.createElement("form");commentForm.className="comment-form visitor-interaction";
          if(visitorBanState.banned)commentForm.classList.add("hidden");
          const nameInput=document.createElement("input");nameInput.type="text";nameInput.maxLength=32;nameInput.placeholder="Name (optional)";
          const commentInput=document.createElement("textarea");commentInput.maxLength=1000;commentInput.required=true;commentInput.placeholder="Write a comment...";
          const commentSubmit=document.createElement("button");commentSubmit.type="submit";commentSubmit.className="action comment-submit";commentSubmit.textContent="Post comment";
          const commentStatus=document.createElement("div");commentStatus.className="comment-status";
          commentForm.append(nameInput,commentInput,commentSubmit,commentStatus);
          commentsContent.append(commentsList,commentForm);comments.append(commentsToggle,commentsContent);article.append(comments);
          let commentsLoaded=false;
          let commentsLoading=false;
          let commentsRefreshTimer=null;
          const commentHeaders={apikey:SUPABASE_ANON_KEY};
          const refreshCommentsLive=()=>{
            if(!commentsLoaded||commentsContent.classList.contains("hidden"))return;
            clearTimeout(commentsRefreshTimer);
            commentsRefreshTimer=setTimeout(()=>loadComments(true),180);
          };
          if(!window.bdCommentRefreshers)window.bdCommentRefreshers=new Map();
          window.bdCommentRefreshers.set(String(announcement.id),refreshCommentsLive);
          // Keep open comment threads fresh even if Supabase Realtime is not enabled.
          // Realtime is the primary update path. Use a slower fallback poll
          // only while the shared Realtime connection is unavailable.
          const commentsPollTimer=setInterval(()=>{
            if(!musicRealtimeConnected&&!document.hidden&&!commentsContent.classList.contains("hidden")&&commentsLoaded&&!commentsLoading&&!commentsContent.contains(document.activeElement)){
              loadComments(true);
            }
          },15000);
          async function sendComment(text,parentId=null,authorName=null){
            const response=await fetch(SUPABASE_URL+"/rest/v1/announcement_comments",{method:"POST",headers:{...commentHeaders,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({announcement_id:String(announcement.id),visitor_id:visitorId,author_name:(authorName??nameInput.value).trim().slice(0,32)||"Guest",body:text,parent_comment_id:parentId})});
            if(!response.ok){const detail=await response.text();throw new Error(detail||"Could not post comment");}
          }
          async function loadComments(silent=false){
            if(commentsLoading)return;
            commentsLoading=true;
            if(!silent)commentsList.innerHTML='<div class="comment-status">Loading comments...</div>';
            try{
              const base=SUPABASE_URL+"/rest/v1/announcement_comments?announcement_id=eq."+encodeURIComponent(announcement.id);
              const [commentsResponse,likesResponse]=await Promise.all([
                fetch(base+"&select=id,parent_comment_id,author_name,body,created_at,visitor_id,is_pinned&order=created_at.asc",{headers:commentHeaders,cache:"no-store"}),
                fetch(SUPABASE_URL+"/rest/v1/announcement_comment_likes?announcement_id=eq."+encodeURIComponent(announcement.id)+"&select=comment_id,visitor_id",{headers:commentHeaders,cache:"no-store"})
              ]);
              if(!commentsResponse.ok)throw new Error("Comments unavailable: "+await commentsResponse.text());
              if(!likesResponse.ok)throw new Error("Comment likes unavailable: "+await likesResponse.text());
              const rows=await commentsResponse.json(),likes=await likesResponse.json();commentsList.innerHTML="";
              const likesByComment=new Map();
              likes.forEach(like=>{const key=String(like.comment_id);if(!likesByComment.has(key))likesByComment.set(key,[]);likesByComment.get(key).push(like.visitor_id);});
              const children=new Map();
              rows.forEach(row=>{const key=row.parent_comment_id==null?"root":String(row.parent_comment_id);if(!children.has(key))children.set(key,[]);children.get(key).push(row);});
              function renderComment(row,depth=0){
                const item=document.createElement("div");item.className="comment";item.style.marginLeft=depth?"16px":"0";
                const head=document.createElement("div");head.className="comment-head";
                const author=document.createElement("span");author.className="comment-name";author.textContent=row.author_name||"Guest";
                const time=document.createElement("time");time.textContent=new Date(row.created_at).toLocaleString();
                head.append(author,time);
                if(row.is_pinned){const pinned=document.createElement("span");pinned.className="pin-badge";pinned.textContent="Pinned";head.append(pinned);}
                const body=document.createElement("div");body.className="comment-body";body.textContent=row.body;
                const actions=document.createElement("div");actions.className="comment-actions";
                const rowLikes=likesByComment.get(String(row.id))||[];
                const liked=rowLikes.includes(visitorId);
                const likeButton=document.createElement("button");likeButton.type="button";likeButton.className="reaction-btn comment-like";likeButton.textContent=(liked?"Liked":"Like")+" ("+rowLikes.length+")";likeButton.disabled=liked;
                likeButton.addEventListener("click",async()=>{
                  likeButton.disabled=true;
                  try{
                    const response=await fetch(SUPABASE_URL+"/rest/v1/announcement_comment_likes",{method:"POST",headers:{...commentHeaders,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({announcement_id:String(announcement.id),comment_id:row.id,visitor_id:visitorId})});
                    if(!response.ok){const detail=await response.text();if(!detail.includes("duplicate key"))throw new Error(detail||"Could not like comment");}
                    await loadComments();
                  }catch(error){likeButton.disabled=false;console.warn(error);alert("Could not like this comment. "+error.message.slice(0,100));}
                });
                const reportButton=document.createElement("button");reportButton.type="button";reportButton.className="reaction-btn";reportButton.textContent="Report";
                const reportForm=document.createElement("form");reportForm.className="comment-form hidden";
                const reportReason=document.createElement("select");reportReason.required=true;
                [["","Select a reason"],["spam","Spam"],["harassment","Harassment or bullying"],["hate","Hate or abusive content"],["inappropriate","Inappropriate content"],["other","Other"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;reportReason.append(option);});
                const reportDetails=document.createElement("textarea");reportDetails.maxLength=500;reportDetails.placeholder="Additional details (optional)";
                const reportSubmit=document.createElement("button");reportSubmit.type="submit";reportSubmit.className="action comment-submit";reportSubmit.textContent="Submit report";
                const reportStatus=document.createElement("div");reportStatus.className="comment-status";
                reportForm.append(reportReason,reportDetails,reportSubmit,reportStatus);
                reportButton.addEventListener("click",()=>reportForm.classList.toggle("hidden"));
                reportForm.addEventListener("submit",async event=>{
                  event.preventDefault();if(!reportReason.value)return;
                  reportSubmit.disabled=true;reportStatus.textContent="Submitting...";
                  try{
                    const response=await fetch(SUPABASE_URL+"/rest/v1/announcement_comment_reports",{method:"POST",headers:{...commentHeaders,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({announcement_id:String(announcement.id),comment_id:row.id,visitor_id:visitorId,reason:reportReason.value,details:reportDetails.value.trim().slice(0,500)||null})});
                    if(!response.ok){const detail=await response.text();if(detail.includes("duplicate key"))throw new Error("You have already reported this comment.");throw new Error(detail||"Could not submit report");}
                    reportStatus.textContent="Report submitted. Thank you.";reportReason.disabled=true;reportDetails.disabled=true;reportSubmit.disabled=true;reportButton.disabled=true;reportButton.textContent="Reported";
                  }catch(error){reportStatus.textContent=error.message.slice(0,160);reportSubmit.disabled=false;}
                });
                const replyButton=document.createElement("button");replyButton.type="button";replyButton.className="reaction-btn";replyButton.textContent="Reply";
                const replyForm=document.createElement("form");replyForm.className="comment-form hidden";
                const replyName=document.createElement("input");replyName.type="text";replyName.maxLength=32;replyName.placeholder="Name (optional)";
                const replyInput=document.createElement("textarea");replyInput.maxLength=1000;replyInput.required=true;replyInput.placeholder="Write a reply...";
                const replySubmit=document.createElement("button");replySubmit.type="submit";replySubmit.className="action comment-submit";replySubmit.textContent="Post reply";
                const replyStatus=document.createElement("div");replyStatus.className="comment-status";
                replyForm.append(replyName,replyInput,replySubmit,replyStatus);
                replyButton.addEventListener("click",()=>replyForm.classList.toggle("hidden"));
                replyForm.addEventListener("submit",async event=>{
                  event.preventDefault();const text=replyInput.value.trim();if(!text)return;
                  replySubmit.disabled=true;replyStatus.textContent="Posting...";
                  try{await sendComment(text,row.id,replyName.value);replyInput.value="";replyName.value="";replyStatus.textContent="";await loadComments();}
                  catch(error){replyStatus.textContent="Could not post reply. "+error.message.slice(0,120);}
                  finally{replySubmit.disabled=false;}
                });
                actions.append(likeButton,replyButton,reportButton);
                if(isSiteAdmin){
                  const adminDetails=document.createElement("details");adminDetails.className="comment-admin-tools";
                  const adminSummary=document.createElement("summary");adminSummary.textContent="Admin actions";
                  const adminActions=document.createElement("div");adminActions.className="comment-admin-actions";
                  const banButton=document.createElement("button");banButton.type="button";banButton.className="reaction-btn";banButton.textContent="Ban visitor";
                  banButton.addEventListener("click",async()=>{const reason=prompt("Reason for banning this visitor (optional):","Abuse of comments");if(reason===null)return;try{await createVisitorBan(row.visitor_id,reason);banButton.textContent="Banned";banButton.disabled=true;}catch(error){alert("Could not ban visitor: "+error.message);}});
                  const pinComment=document.createElement("button");pinComment.type="button";pinComment.className="reaction-btn";pinComment.textContent=row.is_pinned?"Unpin comment":"Pin comment";
                  pinComment.addEventListener("click",async()=>{const {error}=await supabase.from("announcement_comments").update({is_pinned:!row.is_pinned}).eq("id",row.id);if(error)alert("Could not update comment: "+error.message);else loadComments();});
                  const deleteComment=document.createElement("button");deleteComment.type="button";deleteComment.className="reaction-btn";deleteComment.textContent="Delete comment";
                  deleteComment.addEventListener("click",async()=>{if(!confirm("Delete this comment and its replies?"))return;const {error}=await supabase.from("announcement_comments").delete().eq("id",row.id);if(error)alert("Could not delete comment: "+error.message);else loadComments();});
                  adminActions.append(banButton,pinComment,deleteComment);adminDetails.append(adminSummary,adminActions);item.append(adminDetails);
                }
                item.append(head,body,actions,replyForm,reportForm);
                if(visitorBanState.banned){
                  [likeButton,replyButton,reportButton].forEach(button=>button.classList.add("hidden"));
                  replyForm.classList.add("hidden");reportForm.classList.add("hidden");
                }
                (children.get(String(row.id))||[]).forEach(child=>item.append(renderComment(child,depth+1)));
                return item;
              }
              (children.get("root")||[]).forEach(row=>commentsList.append(renderComment(row)));
              if(!rows.length)commentsList.innerHTML='<div class="comment-status">No comments yet.</div>';
              if(visitorBanState.banned){
                commentForm.classList.add("hidden");
                const notice=document.createElement("div");notice.className="comment-status visitor-ban-notice";notice.textContent="You are banned from interacting with this website.";commentsContent.append(notice);
              }
              commentsLoaded=true;commentsToggle.textContent="Comments ("+rows.length+")";
            }catch(error){commentsList.innerHTML='<div class="comment-status">Could not load comments. Check the comments and likes SQL setup.</div>';console.warn(error);}
            finally{commentsLoading=false;}
          }
          commentsToggle.addEventListener("click",()=>{commentsContent.classList.toggle("hidden");if(!commentsContent.classList.contains("hidden")&&!commentsLoaded)loadComments();});
          commentForm.addEventListener("submit",async event=>{
            event.preventDefault();const text=commentInput.value.trim();if(!text)return;
            commentSubmit.disabled=true;commentStatus.textContent="Posting...";
            try{await sendComment(text);commentInput.value="";commentStatus.textContent="";await loadComments();}
            catch(error){commentStatus.textContent="Could not post comment. "+error.message.slice(0,140);}
            finally{commentSubmit.disabled=false;}
          });
          article.dataset.announcementId=announcement.id;
          const READ_IDS_KEY="bd_read_ids";
          const readIds=new Set(JSON.parse(localStorage.getItem(READ_IDS_KEY)||"[]").map(String));
          if(readIds.has(String(announcement.id)))article.classList.add("read");
          article.addEventListener("click",()=>{readIds.add(String(announcement.id));localStorage.setItem(READ_IDS_KEY,JSON.stringify([...readIds]));article.classList.add("read");},{once:true});
          const date = document.createElement("time");
          date.className = "date";
          date.textContent = new Date(announcement.created_at).toLocaleString();
          article.append(date);

          posts.append(article);
        });
        announcementPage++;
        if(!append && data.length){const newest=data.reduce((n,a)=>Math.max(n,new Date(a.created_at).getTime()||0),0);localStorage.setItem("bd_last_seen_at",String(newest));}
        const requestedId=new URLSearchParams(location.search).get("announcement");
        if(requestedId){const target=posts.querySelector('[data-announcement-id="'+CSS.escape(requestedId)+'"]');if(target)target.scrollIntoView({behavior:"smooth",block:"center"});}
        loadMore.classList.toggle("hidden",!announcementHasMore);
      } catch (error) {
        console.error("Announcement loading failed:", error);
        const message = error.name === "AbortError"
          ? "Loading took too long. Please try refreshing."
          : "Could not load announcements. Please refresh to try again.";
        if(!append){posts.innerHTML = '<div class="empty"></div>';posts.firstElementChild.textContent = message;}
      } finally {
        announcementLoading=false;
        loadMore.disabled=false;
        if(announcementHasMore&&posts.children.length)loadMore.classList.remove("hidden");
      }
    }
    document.getElementById("loadMoreBtn").addEventListener("click",()=>loadAnnouncements(true));
    document.getElementById("closeLightbox").addEventListener("click",()=>document.getElementById("imageLightbox").close());
    document.getElementById("imageLightbox").addEventListener("click",e=>{if(e.target.id==="imageLightbox")e.currentTarget.close();});
    const DRAFT_KEY="bd_admin_drafts";
    document.getElementById("saveDraftBtn").addEventListener("click",()=>{const d={title:document.getElementById("title").value,body:document.getElementById("body").value,category:document.getElementById("announcementCategory").value,scheduleAt:document.getElementById("scheduleAt").value,expiresAt:document.getElementById("expiresAt").value};const list=JSON.parse(localStorage.getItem(DRAFT_KEY)||"[]");list.unshift(d);localStorage.setItem(DRAFT_KEY,JSON.stringify(list.slice(0,10)));setStatus(postStatus,"Draft saved in this browser.");});
    document.getElementById("loadDraftBtn").addEventListener("click",()=>{const d=JSON.parse(localStorage.getItem(DRAFT_KEY)||"[]")[0];if(!d){setStatus(postStatus,"No saved draft in this browser.");return;}document.getElementById("title").value=d.title||"";document.getElementById("body").value=d.body||"";document.getElementById("announcementCategory").value=d.category||"General";document.getElementById("scheduleAt").value=d.scheduleAt||"";document.getElementById("expiresAt").value=d.expiresAt||"";setStatus(postStatus,"Latest draft loaded.");});
    document.addEventListener("keydown",e=>{if(e.key==="/"&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();document.getElementById("announcementSearch").focus();}if((e.ctrlKey||e.metaKey)&&e.key==="Enter"&&!dashboard.classList.contains("hidden")){e.preventDefault();document.getElementById("publishBtn").click();}});
    window.addEventListener("focus",()=>{document.title="Bingus Dingus";});
    document.getElementById("adminToggle").addEventListener("click", async () => {
      if (adminArea.classList.contains("hidden")) {
        showLogin();
        adminArea.scrollIntoView({ behavior: "smooth" });
        setStatus(loginStatus, "Loading admin login...");
        try {
          await initializeAdminSdk();
          const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          if (sessionData.session) {
            await checkAdmin(sessionData.session);
          } else {
            showLogin();
            setStatus(loginStatus, "");
          }
        } catch (error) {
          setStatus(loginStatus, error.message);
        }
      } else {
        hideAdmin();
      }
    });


    document.getElementById("loginForm").addEventListener("submit", async (event) => {
      event.preventDefault();

      setStatus(loginStatus, "Signing in...");
      try {
        await initializeAdminSdk();
      } catch (error) {
        setStatus(loginStatus, error.message);
        return;
      }

      const email = document.getElementById("email").value;
      const password = document.getElementById("password").value;

      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        setStatus(loginStatus, error.message);
      }
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
      if (supabase) {
        supabase.auth.signOut();
      }
    });

    document.getElementById("postForm").addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!supabase) return;

      const publishButton = document.getElementById("publishBtn");
      const files=Array.from(document.getElementById("image").files);
      const editingId=document.getElementById("editingId").value;
      const scheduleValue=document.getElementById("scheduleAt").value;
      const allowedTypes=["image/png","image/jpeg","image/webp","image/gif","video/mp4","video/webm","video/ogg","audio/mpeg","audio/mp3","audio/wav","audio/x-wav","audio/ogg","audio/mp4","audio/aac","audio/webm","audio/flac","audio/x-m4a"];
      for(const file of files){
        const ext=file.name.split(".").pop().toLowerCase();
        const valid=allowedTypes.includes(file.type)||/^(jpg|jpeg|png|webp|gif|mp4|webm|ogv|ogg|mp3|wav|m4a|aac|flac)$/.test(ext);
        if(!valid){setStatus(postStatus,"Unsupported file type: "+file.name);return;}
        const large=file.type.startsWith("video/")||file.type.startsWith("audio/")||/^(mp4|webm|ogv|ogg|mp3|wav|m4a|aac|flac)$/.test(ext);
        if(file.size>(large?25:5)*1024*1024){setStatus(postStatus,file.name+" is too large.");return;}
      }

      publishButton.disabled = true;
      publishButton.textContent="Publishing...";
      setStatus(postStatus, "Publishing...");

      try {
        let mediaItems=[];
        if(editingId && files.length===0){
          const {data:existing,error:existingError}=await supabase.from("announcements").select("media_urls,image_url").eq("id",editingId).single();
          if(existingError)throw existingError;
          mediaItems=Array.isArray(existing.media_urls)?existing.media_urls:(existing.image_url?[{url:existing.image_url,type:""}]:[]);
        }
        for(const file of files){
          const ext=file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"")||"bin";
          const fileName=crypto.randomUUID()+"."+ext;
          const {error:uploadError}=await supabase.storage.from("announcements").upload(fileName,file,{upsert:false,contentType:file.type||undefined});
          if(uploadError)throw uploadError;
          mediaItems.push({url:supabase.storage.from("announcements").getPublicUrl(fileName).data.publicUrl,type:file.type||""});
        }
        const title=document.getElementById("title").value.trim();
        const message=document.getElementById("body").value.trim();
        const scheduled_at=scheduleValue?new Date(scheduleValue).toISOString():null;
        const category=document.getElementById("announcementCategory").value||"General";
        const expiresValue=document.getElementById("expiresAt").value;
        const expires_at=expiresValue?new Date(expiresValue).toISOString():null;
        const payload={title,body:message,category,media_urls:mediaItems,scheduled_at,expires_at,image_url:mediaItems.length?(typeof mediaItems[0]==="string"?mediaItems[0]:mediaItems[0].url):null};
        const result=editingId
          ?await supabase.from("announcements").update(payload).eq("id",editingId)
          :await supabase.from("announcements").insert(payload);
        if(result.error)throw result.error;
        if(!editingId&&(!scheduled_at||new Date(scheduled_at)<=new Date())){
          const {error:pushError}=await supabase.functions.invoke("send-announcement-push",{body:{title,body:message}});
          if(pushError)console.warn("Announcement was saved, but background push delivery failed:",pushError);
        }

        event.target.reset();
        document.getElementById("editingId").value="";
        document.getElementById("cancelEditBtn").classList.add("hidden");
        publishButton.textContent="Publish announcement";
        setStatus(postStatus,editingId?"Announcement updated.":"Announcement saved.");
        loadAnnouncements();
        loadAdminPosts();
      } catch (error) {
        setStatus(postStatus, error.message || "Could not publish announcement.");
      } finally {
        publishButton.disabled = false;
        publishButton.textContent=document.getElementById("editingId").value?"Save changes":"Publish announcement";
      }
    });

    async function createVisitorBan(targetVisitorId, reason="") {
      const id=String(targetVisitorId||"").trim();
      if(!id || id.length>80) throw new Error("Enter a valid visitor ID.");
      const {error}=await supabase.from("visitor_bans").upsert({
        visitor_id:id,
        reason:String(reason||"").trim().slice(0,300)||null,
        banned_by:(await supabase.auth.getUser()).data.user?.id||null
      },{onConflict:"visitor_id"});
      if(error)throw error;
      loadVisitorBans();
      return true;
    }
    async function loadVisitorBans() {
      if(!supabase||!isSiteAdmin)return;
      const list=document.getElementById("visitorBanList");
      if(!list)return;
      list.textContent="Loading bans...";
      const {data,error}=await supabase.from("visitor_bans").select("visitor_id,reason,banned_at").order("banned_at",{ascending:false});
      if(error){list.textContent=error.message;return;}
      list.innerHTML="";
      if(!data?.length){list.textContent="No visitors are currently banned.";return;}
      data.forEach(ban=>{
        const row=document.createElement("div");row.className="postrow";
        const info=document.createElement("div");
        const id=document.createElement("strong");id.textContent=ban.visitor_id;
        const detail=document.createElement("small");detail.textContent=(ban.reason||"No reason provided")+" · "+new Date(ban.banned_at).toLocaleString();
        info.append(id,detail);
        const unban=document.createElement("button");unban.type="button";unban.className="action secondary";unban.textContent="Unban";
        unban.addEventListener("click",async()=>{
          unban.disabled=true;
          const {error}=await supabase.from("visitor_bans").delete().eq("visitor_id",ban.visitor_id);
          if(error){alert(error.message);unban.disabled=false;}else loadVisitorBans();
        });
        row.append(info,unban);list.append(row);
      });
    }
    document.getElementById("visitorBanForm").addEventListener("submit",async event=>{
      event.preventDefault();
      const status=document.getElementById("visitorBanStatus");
      const button=event.submitter;
      button.disabled=true;status.textContent="Banning visitor...";
      try{
        await createVisitorBan(document.getElementById("visitorBanId").value,document.getElementById("visitorBanReason").value);
        document.getElementById("visitorBanForm").reset();status.textContent="Visitor banned.";
      }catch(error){status.textContent="Could not ban visitor: "+error.message;}
      finally{button.disabled=false;}
    });
    async function loadAdminPosts() {
      if (!supabase) return;

      const postList = document.getElementById("adminPosts");

      const { data, error } = await supabase
        .from("announcements")
        .select("id,title,body,category,created_at,is_pinned,scheduled_at,expires_at")
        .order("created_at", { ascending: false });

      if (error) {
        postList.textContent = error.message;
        return;
      }

      postList.innerHTML = "";

      if (!data.length) {
        postList.textContent = "No announcements have been published.";
        return;
      }

      data.forEach((announcement) => {
        const row = document.createElement("div");
        row.className = "postrow";

        const info = document.createElement("div");
        const title = document.createElement("strong");
        const date = document.createElement("small");
        const deleteButton = document.createElement("button");
        const actions=document.createElement("div"); actions.className="postrow-actions";
        const editButton=document.createElement("button");
        const pinButton=document.createElement("button");

        title.textContent = announcement.title;
        date.textContent = new Date(announcement.created_at).toLocaleString();
        info.append(title, date);

        editButton.textContent="Edit";
        editButton.className="action secondary";
        editButton.addEventListener("click",()=>{
          document.getElementById("title").value=announcement.title||"";
          document.getElementById("body").value=announcement.body||"";
          document.getElementById("announcementCategory").value=announcement.category||"General";
          document.getElementById("scheduleAt").value=announcement.scheduled_at?new Date(announcement.scheduled_at).toISOString().slice(0,16):"";
          document.getElementById("expiresAt").value=announcement.expires_at?new Date(announcement.expires_at).toISOString().slice(0,16):"";
          document.getElementById("editingId").value=announcement.id;
          document.getElementById("image").value="";
          document.getElementById("publishBtn").textContent="Save changes";
          document.getElementById("cancelEditBtn").classList.remove("hidden");
          document.getElementById("postForm").scrollIntoView({behavior:"smooth"});
        });
        pinButton.textContent=announcement.is_pinned?"Unpin":"Pin";
        pinButton.className="action secondary";
        pinButton.addEventListener("click",async()=>{
          const {error}=await supabase.from("announcements").update({is_pinned:!announcement.is_pinned}).eq("id",announcement.id);
          if(error)alert(error.message);else{loadAdminPosts();loadAnnouncements();}
        });
        deleteButton.textContent = "Delete";
        deleteButton.className = "action danger";

        deleteButton.addEventListener("click", async () => {
          if (!confirm("Delete this announcement?")) return;

          const { error: deleteError } = await supabase
            .from("announcements")
            .delete()
            .eq("id", announcement.id);

          if (deleteError) {
            alert(deleteError.message);
          } else {
            loadAdminPosts();
            loadAnnouncements();
          }
        });

        const historyButton=document.createElement("button");historyButton.textContent="History";historyButton.className="action secondary";
        historyButton.addEventListener("click",async()=>{const {data,error}=await supabase.from("announcement_edits").select("edited_at,previous_data,new_data").eq("announcement_id",String(announcement.id)).order("edited_at",{ascending:false}).limit(20);if(error){alert("Could not load edit history: "+error.message);return;}if(!data.length){alert("No edits recorded for this announcement.");return;}alert(data.map((entry,index)=>{const before=entry.previous_data||{};const after=entry.new_data||{};return (index+1)+". "+new Date(entry.edited_at).toLocaleString()+"\nTitle: "+(before.title||"")+" → "+(after.title||"")+"\nMessage: "+(before.body||"").slice(0,180)+" → "+(after.body||"").slice(0,180);}).join("\n\n"));});
        actions.append(editButton,pinButton,historyButton,deleteButton);
        row.append(info,actions);
        postList.append(row);
      });
    }

    document.getElementById("cancelEditBtn").addEventListener("click",()=>{
      document.getElementById("postForm").reset();
      document.getElementById("editingId").value="";
      document.getElementById("publishBtn").textContent="Publish announcement";
      document.getElementById("cancelEditBtn").classList.add("hidden");
    });
    let notificationPermissionRequested=false;
    let announcementAudioContext=null;
    let announcementSoundBuffer=null;
    let announcementSoundLoading=null;
    
    function unlockAnnouncementSound(){
      const AudioContextClass=window.AudioContext||window.webkitAudioContext;
      if(!AudioContextClass)return;
      if(!announcementAudioContext)announcementAudioContext=new AudioContextClass();
      if(announcementAudioContext.state==="suspended")announcementAudioContext.resume().catch(()=>{});
      if(!announcementSoundLoading){
        announcementSoundLoading=fetch("/assets/notification-sound.20261204.b64").then(response=>{if(!response.ok)throw new Error("Sound file unavailable");return response.text();}).then(encoded=>{const binary=atob(encoded.trim());const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return announcementAudioContext.decodeAudioData(bytes.buffer);}).then(buffer=>{announcementSoundBuffer=buffer;}).catch(error=>console.warn("Could not load announcement sound:",error));
      }
    }
    async function playAnnouncementSound(){
      if(!announcementAudioContext)unlockAnnouncementSound();
      if(!announcementAudioContext)return;
      try{
        if(announcementAudioContext.state==="suspended")await announcementAudioContext.resume();
        if(!announcementSoundBuffer&&announcementSoundLoading)await announcementSoundLoading;
        if(!announcementSoundBuffer||announcementAudioContext.state!=="running")return;
        const source=announcementAudioContext.createBufferSource();
        source.buffer=announcementSoundBuffer;
        source.connect(announcementAudioContext.destination);
        source.start();
      }catch(error){
        console.warn("Could not play announcement sound:",error);
      }
    }
    const PUSH_VAPID_PUBLIC_KEY="BLbXyQy3dOB_RkBJj1hze33KFarOBmsfOu_809TP1l6qp4WUSqDWDFpMemPcIXp_oJjB9yTfr9BQkiQdSXYKsVk";
    function pushKeyBytes(value){
      const padding="=".repeat((4-value.length%4)%4);
      const raw=atob((value+padding).replace(/-/g,"+").replace(/_/g,"/"));
      return Uint8Array.from(raw,ch=>ch.charCodeAt(0));
    }
    async function enablePushNotifications(){
      const button=document.getElementById("notificationToggle");
      const status=document.getElementById("notificationStatus");
      button.disabled=true;
      try{
        if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window))throw new Error("This browser does not support background push notifications.");
        let permission=Notification.permission;
        if(permission==="default")permission=await Notification.requestPermission();
        if(permission!=="granted")throw new Error(permission==="denied"?"Notifications are blocked in browser settings.":"Notification permission wasn't granted.");
        const registration=await navigator.serviceWorker.register("/sw.js",{scope:"/"});
        await navigator.serviceWorker.ready;
        let subscription=await registration.pushManager.getSubscription();
        if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushKeyBytes(PUSH_VAPID_PUBLIC_KEY)});
        const details=subscription.toJSON();
        const {error:saveError}=await supabase.from("push_subscriptions").upsert({
          visitor_id:visitorId,
          endpoint:details.endpoint,
          p256dh:details.keys.p256dh,
          auth:details.keys.auth
        },{onConflict:"endpoint",ignoreDuplicates:true});
        if(saveError)throw saveError;
        button.textContent="Notifications enabled";
        status.textContent="Background notifications are enabled on this device.";
      }catch(error){
        button.disabled=false;
        button.textContent=Notification.permission==="granted"?"Finish enabling notifications":"Enable notifications";
        status.textContent=error.message||"Could not enable push notifications.";
        console.warn("Push notification setup failed:",error);
      }
    }
    function syncNotificationButton(){
      const button=document.getElementById("notificationToggle");
      const status=document.getElementById("notificationStatus");
      if(!button)return;
      if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window)){
        button.textContent="Notifications unavailable";button.disabled=true;
        status.textContent="This browser does not support background push notifications.";
      }else if(Notification.permission==="denied"){
        button.textContent="Notifications blocked";button.disabled=true;
        status.textContent="Notifications are blocked in your browser settings.";
      }else if(Notification.permission==="granted"){
        button.textContent="Finish enabling notifications";button.disabled=false;
        status.textContent="Allow this device to receive announcements in the background.";
      }else{
        button.textContent="Enable notifications";button.disabled=false;
        status.textContent="Get announcement notifications, even when this website is closed.";
      }
      button.addEventListener("click",enablePushNotifications);
    }
    window.addEventListener("pointerdown",unlockAnnouncementSound,{once:true});
    window.addEventListener("keydown",unlockAnnouncementSound,{once:true});
    syncNotificationButton();
    let musicRealtimeConnected=false;
    let musicFallbackTimer=null;
    function startAnnouncementUpdates() {
      if (!supabase || announcementChannel) return;

      announcementChannel = supabase
        .channel("public-announcements-live")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "announcements" },
          (payload) => {
            loadAnnouncements();
            if(!dashboard.classList.contains("hidden"))loadAdminPosts();
            if(payload.eventType==="INSERT"){
              const item=payload.new||{};
              if(!item.scheduled_at||new Date(item.scheduled_at)<=new Date()){
                playAnnouncementSound();
                document.title="New announcement · Bingus Dingus";
                // Background delivery is handled by Web Push through the service worker.
              }
            }
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "site_settings", filter: "setting_key=eq.site_event" },
          (payload) => {
            if(payload.eventType==="DELETE"){applySiteEvent({mode:"off"});return;}
            if(payload.new&&payload.new.setting_value)applySiteEvent(payload.new.setting_value);
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "site_settings", filter: "setting_key=eq.music_audio_url" },
          () => { loadMusicSettings(); }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "announcement_comments" },
          (payload) => {
            const row = payload.new && payload.new.announcement_id ? payload.new : payload.old;
            const refresh = row && window.bdCommentRefreshers && window.bdCommentRefreshers.get(String(row.announcement_id));
            if (refresh) refresh();
          }
        )
        .on("postgres_changes",{event:"*",schema:"public",table:"site_polls"},()=>{
          if(typeof loadPublicPolls==="function")loadPublicPolls();
          if(!dashboard.classList.contains("hidden")&&typeof loadAdminPolls==="function")loadAdminPolls();
        })
        .on("postgres_changes",{event:"*",schema:"public",table:"site_files"},()=>{
          if(typeof loadStuffFiles==="function")loadStuffFiles();
        })
        .on("postgres_changes",{event:"*",schema:"public",table:"announcement_reactions"},()=>{
          loadAnnouncements();
        })
        .on("postgres_changes",{event:"*",schema:"public",table:"announcement_comment_likes"},payload=>{
          const row=payload.new&&payload.new.comment_id?payload.new:payload.old;
          if(row?.announcement_id&&window.bdCommentRefreshers)window.bdCommentRefreshers.forEach(fn=>fn());
        })
        .on("postgres_changes",{event:"*",schema:"public",table:"community_suggestions"},()=>{
          if(!dashboard.classList.contains("hidden"))loadExtraAdminTools();
        })
        .on("postgres_changes",{event:"*",schema:"public",table:"announcement_comment_reports"},()=>{
          if(!dashboard.classList.contains("hidden"))loadExtraAdminTools();
        })
        .subscribe((status) => {
          musicRealtimeConnected=status==="SUBSCRIBED";
          if(musicRealtimeConnected){
            if(musicFallbackTimer){clearInterval(musicFallbackTimer);musicFallbackTimer=null;}
          }else if(!musicFallbackTimer){
            musicFallbackTimer=setInterval(()=>{
              if(document.hidden)return;
              loadMusicSettings();
              loadSiteEvent();
              if(!document.getElementById("pollsTabPanel")?.hidden&&typeof loadPublicPolls==="function")loadPublicPolls();
              if(!document.getElementById("stuffTabPanel")?.hidden&&typeof loadStuffFiles==="function")loadStuffFiles();
              loadAnnouncements();
            },45000);
          }
        });
    }

    setInterval(()=>{if(discordStatusSince){const mins=Math.floor((Date.now()-discordStatusSince)/60000);const labels={online:"Online",idle:"Idle",dnd:"Do Not Disturb"};document.getElementById("discordStatus").textContent=labels[discordStatusValue]+" · "+(mins<60?mins+"m":Math.floor(mins/60)+"h "+mins%60+"m");}},60000);

    // Community content tabs and public file library.
    (() => {
      const tabs=[
        {button:document.getElementById("announcementsTab"),panel:document.getElementById("announcementsTabPanel")},
        {button:document.getElementById("pollsTab"),panel:document.getElementById("pollsTabPanel")},
        {button:document.getElementById("stuffTab"),panel:document.getElementById("stuffTabPanel")}
      ];
      tabs.forEach(({button})=>button?.addEventListener("click",()=>{
        tabs.forEach(item=>{
          const active=item.button===button;
          item.button.classList.toggle("active",active);
          item.button.setAttribute("aria-selected",String(active));
          item.panel.hidden=!active;
        });
        if(button.id==="stuffTab")loadStuffFiles();
      }));
    })();

    let stuffCategory="All";
    let stuffLoaded=false;
    let stuffLoading=false;
    const STUFF_BUCKET="stuff-files";
    const STUFF_MAX_BYTES=500*1024*1024;
    const stuffFilesEl=document.getElementById("stuffFiles");
    const stuffUploadPanel=document.getElementById("stuffAdminUpload");
    function formatStuffSize(bytes){
      if(!Number.isFinite(Number(bytes)))return "Unknown size";
      const units=["B","KB","MB","GB"];let n=Number(bytes),u=0;
      while(n>=1024&&u<units.length-1){n/=1024;u++;}
      return (u===0?Math.round(n):n.toFixed(1))+" "+units[u];
    }
    function renderStuffFiles(rows){
      stuffFilesEl.replaceChildren();
      if(!rows.length){const empty=document.createElement("div");empty.className="empty";empty.textContent="No files in this category yet.";stuffFilesEl.append(empty);return;}
      rows.forEach(row=>{
        const card=document.createElement("article");card.className="stuff-file-card";
        const top=document.createElement("div");top.className="stuff-file-top";
        const title=document.createElement("h3");title.textContent=row.title;
        const badge=document.createElement("span");badge.className="stuff-category-badge";badge.textContent=row.category;
        top.append(title,badge);card.append(top);
        if(row.description){const desc=document.createElement("p");desc.className="stuff-file-description";desc.textContent=row.description;card.append(desc);}
        const meta=document.createElement("div");meta.className="stuff-file-meta";
        const name=document.createElement("span");name.className="stuff-file-name";name.textContent=row.file_name;
        const size=document.createElement("span");size.textContent=formatStuffSize(row.file_size);
        const date=document.createElement("span");date.textContent=new Date(row.created_at).toLocaleDateString();
        meta.append(name,size,date);card.append(meta);
        const actions=document.createElement("div");actions.className="stuff-file-actions";
        const link=document.createElement("a");link.className="action stuff-download";link.href=row.public_url;link.target="_blank";link.rel="noopener noreferrer";link.download=row.file_name;link.textContent="Download";actions.append(link);
        if(isSiteAdmin){const del=document.createElement("button");del.className="action danger";del.type="button";del.textContent="Delete";del.addEventListener("click",()=>deleteStuffFile(row,del));actions.append(del);}
        card.append(actions);stuffFilesEl.append(card);
      });
    }
        async function loadStuffFiles(force=false){
      if(stuffLoading||(!force&&stuffLoaded))return;
      stuffLoading=true;stuffFilesEl.innerHTML='<div class="empty">Loading files...</div>';
      try{
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),12000);
        try{
          const params=new URLSearchParams({select:"id,title,description,category,file_name,storage_path,public_url,file_size,created_at",order:"created_at.desc",limit:"250"});
          if(stuffCategory!=="All")params.set("category","eq."+stuffCategory);
          const response=await fetch(SUPABASE_URL+"/rest/v1/site_files?"+params.toString(),{
            headers:{apikey:SUPABASE_ANON_KEY,Accept:"application/json"},
            cache:"no-store",signal:controller.signal
          });
          if(!response.ok){
            const detail=await response.text().catch(()=>"");
            throw new Error("Stuff library request failed (HTTP "+response.status+"). "+detail.slice(0,240));
          }
          const data=await response.json();
          renderStuffFiles(data||[]);stuffLoaded=true;
        }finally{clearTimeout(timeout);}
      }catch(error){
        stuffFilesEl.textContent=error.name==="AbortError"?"Stuff library request timed out.":"Could not load files: "+(error.message||"check the Stuff library SQL setup.");
        console.warn("Could not load Stuff files:",error);
      }finally{stuffLoading=false;}
    }
    document.querySelectorAll(".stuff-filter").forEach(button=>button.addEventListener("click",()=>{
      stuffCategory=button.dataset.stuffCategory;
      document.querySelectorAll(".stuff-filter").forEach(item=>item.classList.toggle("active",item===button));
      loadStuffFiles(true);
    }));
    window.bdLoadStuffFiles=loadStuffFiles;
    async function deleteStuffFile(row,button){
      if(!isSiteAdmin||!confirm("Delete "+row.file_name+"? This cannot be undone."))return;
      button.disabled=true;
      try{
        const {error:storageError}=await supabase.storage.from(STUFF_BUCKET).remove([row.storage_path]);
        if(storageError)throw storageError;
        const {error}=await supabase.from("site_files").delete().eq("id",row.id);
        if(error)throw error;
        stuffLoaded=false;await loadStuffFiles(true);
      }catch(error){alert("Could not delete file: "+error.message);button.disabled=false;}
    }
    document.getElementById("stuffUploadForm").addEventListener("submit",async event=>{
      event.preventDefault();
      if(!isSiteAdmin){document.getElementById("stuffUploadStatus").textContent="Admin access required.";return;}
      const file=document.getElementById("stuffFile").files[0];
      const title=document.getElementById("stuffTitle").value.trim();
      const description=document.getElementById("stuffDescription").value.trim();
      const category=document.getElementById("stuffCategory").value;
      const status=document.getElementById("stuffUploadStatus");
      const button=document.getElementById("stuffUploadButton");
      if(!file||!title)return;
      if(file.size>STUFF_MAX_BYTES){status.textContent="That file is larger than 500 MB.";return;}
      button.disabled=true;status.textContent="Uploading...";
      const safeName=file.name.replace(/[\\/\\?%*:|"<>]/g,"_").slice(0,180)||"download";
      const path=crypto.randomUUID()+"/"+safeName;
      try{
        const {error:uploadError}=await supabase.storage.from(STUFF_BUCKET).upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});
        if(uploadError)throw uploadError;
        const publicUrl=supabase.storage.from(STUFF_BUCKET).getPublicUrl(path).data.publicUrl;
        const {data:userData,error:userError}=await supabase.auth.getUser();
        if(userError||!userData?.user)throw userError||new Error("Admin session expired. Please log in again.");
        const {error:rowError}=await supabase.from("site_files").insert({title,description,category,file_name:file.name,storage_path:path,public_url:publicUrl,file_size:file.size,content_type:file.type||"application/octet-stream",uploaded_by:userData.user.id});
        if(rowError){await supabase.storage.from(STUFF_BUCKET).remove([path]);throw rowError;}
        event.target.reset();status.textContent="File uploaded.";
        stuffLoaded=false;await loadStuffFiles(true);
      }catch(error){status.textContent="Upload failed: "+error.message;console.error("Stuff upload failed:",error);}
      finally{button.disabled=false;}
    });

    async function loadPublicPolls(){
      const host=document.getElementById("publicPolls");if(!host)return;
      try{
        const pollController=new AbortController();
        const pollTimeout=setTimeout(()=>pollController.abort(),12000);
        let r;
        try{
          r=await fetch(SUPABASE_URL+"/rest/v1/site_polls?select=id,question,options,closes_at,created_at,is_active,hide_results_until_closed&order=is_active.desc,created_at.desc&limit=30",{
            headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store",signal:pollController.signal
          });
        }finally{clearTimeout(pollTimeout);}
        if(!r.ok){
          const detail=await r.text().catch(()=>"");
          console.error("Poll list request failed:",r.status,detail);
          if(r.status===401||r.status===403)throw new Error("Polls are blocked by database permissions. Run the poll-read-fix.sql repair in Supabase.");
          if(r.status===404)throw new Error("The polls table was not found. Run the community-features.sql migration in Supabase.");
          throw new Error("Polls could not load (HTTP "+r.status+"). Check the Supabase SQL setup.");
        }
        const polls=await r.json();host.replaceChildren();
        if(!polls.length){host.textContent="No polls yet.";return;}
        for(const poll of polls){
          const card=document.createElement("article");card.className="poll-card";card.dataset.pollId=String(poll.id);
          const title=document.createElement("h3");title.textContent=poll.question;card.append(title);
          const status=document.createElement("div");status.className="poll-countdown";status.setAttribute("role","status");
          const closeAt=poll.closes_at?new Date(poll.closes_at).getTime():null;
          const hiddenResults=poll.hide_results_until_closed===true;
          const choices=document.createElement("div");choices.setAttribute("role","group");choices.setAttribute("aria-label","Poll options");
          const votedKey="bd_poll_voted_"+poll.id,already=localStorage.getItem(votedKey)==="1";
          const inputs=[];
          (poll.options||[]).forEach((option,index)=>{
            const label=document.createElement("label");label.className="poll-option";
            const input=document.createElement("input");input.type="radio";input.name="poll_"+poll.id;input.value=String(index);
            input.disabled=already||poll.is_active===false||(closeAt!==null&&Number.isFinite(closeAt)&&closeAt<=Date.now());
            const span=document.createElement("span");span.textContent=String(option);
            label.append(input,span);choices.append(label);inputs.push(input);
          });
          const actions=document.createElement("div");actions.className="admin-button-row";
          const vote=document.createElement("button");vote.type="button";vote.className="action";
          vote.textContent=(poll.is_active===false||(closeAt!==null&&Number.isFinite(closeAt)&&closeAt<=Date.now()))?"Voting closed":already?"Vote recorded":"Vote";
          vote.disabled=already||poll.is_active===false||(closeAt!==null&&Number.isFinite(closeAt)&&closeAt<=Date.now());
          const results=document.createElement("div");results.className="poll-results";
          let resultsLoaded=false;
          const showResults=async()=>{
            const res=await fetch(SUPABASE_URL+"/rest/v1/rpc/get_site_poll_results",{
              method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
              body:JSON.stringify({p_poll_id:poll.id}),cache:"no-store"
            });
            if(!res.ok){results.textContent="Results are unavailable right now.";return;}
            const data=await res.json();
            if(data&&data.hidden===true){results.textContent="Results will be available when voting closes.";return;}
            resultsLoaded=true;results.replaceChildren();
            const counts=data.counts||[],total=Number(data.total||0);
            (poll.options||[]).forEach((option,index)=>{
              const count=Number(counts[index]||0),pct=total?Math.round(count/total*100):0;
              const row=document.createElement("div");row.className="poll-result-row";
              const name=document.createElement("span");name.textContent=String(option);
              const value=document.createElement("strong");value.textContent=count+" · "+pct+"%";
              const track=document.createElement("div");track.className="poll-result-track";
              const fill=document.createElement("span");fill.style.width=pct+"%";track.append(fill);
              row.append(name,value,track);results.append(row);
            });
            const meta=document.createElement("div");meta.className="poll-meta";meta.textContent=total+" vote"+(total===1?"":"s");results.append(meta);
          };
          const isClosed=()=>poll.is_active===false||(closeAt!==null&&Number.isFinite(closeAt)&&closeAt<=Date.now());
          const updateCountdown=()=>{
            const remaining=closeAt===null?null:closeAt-Date.now();
            if(isClosed()){
              status.textContent="Voting closed";status.classList.add("closed");
              vote.disabled=true;vote.textContent="Voting closed";inputs.forEach(input=>input.disabled=true);
              if(hiddenResults&&!resultsLoaded&&!card.dataset.resultsLoading){card.dataset.resultsLoading="1";showResults();}
            }else{
              status.classList.remove("closed");
              if(remaining===null||!Number.isFinite(remaining))status.textContent="Open";
              else{
                const seconds=Math.max(0,Math.floor(remaining/1000));
                const days=Math.floor(seconds/86400),hours=Math.floor((seconds%86400)/3600),minutes=Math.floor((seconds%3600)/60),secs=seconds%60;
                status.textContent="Closes in "+(days?days+"d "+hours+"h":hours?hours+"h "+minutes+"m":minutes?minutes+"m":secs+"s");
              }
            }
          };
          card.updatePollCountdown=updateCountdown;updateCountdown();
          vote.addEventListener("click",async()=>{
            const selected=choices.querySelector('input[type="radio"]:checked');if(!selected)return;
            vote.disabled=true;vote.textContent="Submitting...";
            try{
              const response=await fetch(SUPABASE_URL+"/rest/v1/rpc/cast_site_poll_vote",{
                method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
                body:JSON.stringify({p_poll_id:poll.id,p_visitor_id:visitorId,p_option_index:Number(selected.value)})
              });
              if(!response.ok){const err=await response.json().catch(()=>({message:"Vote failed"}));throw new Error(err.message||"Vote failed");}
              localStorage.setItem(votedKey,"1");inputs.forEach(input=>input.disabled=true);vote.textContent="Vote recorded";
              if(hiddenResults&&!isClosed())results.textContent="Results will be available when voting closes.";
              else await showResults();
            }catch(error){vote.disabled=false;vote.textContent="Vote";alert(error.message);}
          });
          actions.append(vote);card.append(status,choices,actions,results);host.append(card);
          if(hiddenResults&&!isClosed())results.textContent="Results will be available when voting closes.";
          else await showResults();
        }
        if(window.bdPollCountdownTimer)clearInterval(window.bdPollCountdownTimer);
        window.bdPollCountdownTimer=setInterval(()=>{
          if(document.hidden)return;
          document.querySelectorAll("#publicPolls .poll-card").forEach(card=>{if(typeof card.updatePollCountdown==="function")card.updatePollCountdown();});
        },1000);
      }catch(error){host.textContent=error.name==="AbortError"?"Poll request timed out.":(error.message||"Could not load polls.");console.warn("Could not load polls:",error);}
    }
    window.bdLoadPublicPolls=loadPublicPolls;
    loadPublicPolls();
    async function loadAdminSuggestions(){
      const host=document.getElementById("suggestionAdminList");
      if(!host||!supabase||!isSiteAdmin)return;
      host.textContent="Loading suggestions...";
      try{
        const result=await Promise.race([
          supabase.from("community_suggestions").select("id,display_name,suggestion,status,created_at").order("created_at",{ascending:false}).limit(100),
          new Promise((_,reject)=>setTimeout(()=>reject(new Error("Request timed out. Check your connection and Supabase.")),12000))
        ]);
        host.replaceChildren();
        if(result.error)throw result.error;
        if(!result.data?.length){host.textContent="No suggestions yet.";return;}
        result.data.forEach(item=>{
          const row=document.createElement("div");row.className="suggestion-admin-row";
          const main=document.createElement("div");main.className="suggestion-admin-main";
          const heading=document.createElement("strong");heading.textContent=item.display_name||"Guest";
          const date=document.createElement("small");date.textContent=item.created_at?new Date(item.created_at).toLocaleString():"";
          const body=document.createElement("p");body.textContent=item.suggestion||"";
          main.append(heading,date,body);
          const controls=document.createElement("div");controls.className="suggestion-admin-controls";
          const state=document.createElement("select");
          [["new","New"],["reviewed","Reviewed"],["accepted","Accepted"],["declined","Declined"]].forEach(([value,label])=>state.add(new Option(label,value)));
          state.value=item.status||"new";
          state.addEventListener("change",async()=>{
            state.disabled=true;
            const {error}=await supabase.from("community_suggestions").update({status:state.value}).eq("id",item.id);
            if(error){alert("Could not update suggestion: "+error.message);state.value=item.status||"new";}
            else item.status=state.value;
            state.disabled=false;
          });
          const remove=document.createElement("button");remove.type="button";remove.className="action danger";remove.textContent="Delete";
          remove.addEventListener("click",async()=>{
            if(!confirm("Delete this suggestion?"))return;
            remove.disabled=true;
            const {error}=await supabase.from("community_suggestions").delete().eq("id",item.id);
            if(error){alert("Could not delete suggestion: "+error.message);remove.disabled=false;}
            else row.remove();
          });
          controls.append(state,remove);row.append(main,controls);host.append(row);
        });
      }catch(error){host.textContent="Could not load suggestions: "+(error.message||"Unknown error");}
    }

    document.getElementById("suggestionForm")?.addEventListener("submit",async event=>{
      event.preventDefault();
      const status=document.getElementById("suggestionStatus"),button=document.getElementById("sendSuggestionBtn");
      if(visitorBanState.banned){status.textContent="Your visitor ID is banned from interacting with this website.";return;}
      const textValue=document.getElementById("suggestionText").value.trim();
      const name=document.getElementById("suggestionName").value.trim().slice(0,32)||"Guest";
      if(textValue.length<5||textValue.length>1000){status.textContent="Suggestions must be 5–1000 characters.";return;}
      button.disabled=true;status.textContent="Sending...";
      try{
        const {error}=await supabase.from("community_suggestions").insert({visitor_id:visitorId,display_name:name,suggestion:textValue,status:"new"});
        if(error)throw error;
        event.target.reset();status.textContent="Suggestion sent. Thank you!";
      }catch(error){status.textContent="Could not send suggestion: "+(error.message||"Unknown error");}
      finally{button.disabled=false;}
    });

    async function loadAdminPolls(){
      if(!supabase||!isSiteAdmin)return;
      const host=document.getElementById("pollAdminList");
      const {data,error}=await supabase.from("site_polls").select("id,question,options,is_active,closes_at,hide_results_until_closed")
        .order("is_active",{ascending:false}).order("created_at",{ascending:false}).limit(30);
      host.replaceChildren();
      if(error){host.textContent="Run community-upgrades.sql to enable the new poll controls.";return;}
      if(!data?.length){host.textContent="No polls created yet.";return;}
      data.forEach(p=>{
        const row=document.createElement("div");row.className="poll-admin-row";
        const info=document.createElement("div");info.className="poll-admin-info";
        const label=document.createElement("strong");label.textContent=p.question;
        const meta=document.createElement("small");meta.textContent=(p.is_active?"Open":"Closed")+" · "+(p.hide_results_until_closed?"Results hidden until close":"Results visible");
        info.append(label,meta);
        const actions=document.createElement("div");actions.className="poll-admin-actions";
        const closeBtn=document.createElement("button");closeBtn.type="button";closeBtn.className="action secondary";closeBtn.textContent=p.is_active?"Close":"Reopen";
        closeBtn.addEventListener("click",async()=>{
          closeBtn.disabled=true;const expired=p.closes_at&&new Date(p.closes_at).getTime()<=Date.now();
          const update={is_active:!p.is_active};if(!p.is_active&&expired)update.closes_at=null;
          const {error}=await supabase.from("site_polls").update(update).eq("id",p.id);
          if(error)alert("Could not update poll: "+error.message);
          await loadAdminPolls();await loadPublicPolls();
        });
        const visibilityBtn=document.createElement("button");visibilityBtn.type="button";visibilityBtn.className="action secondary";visibilityBtn.textContent=p.hide_results_until_closed?"Show results":"Hide results";
        visibilityBtn.addEventListener("click",async()=>{
          visibilityBtn.disabled=true;
          const {error}=await supabase.from("site_polls").update({hide_results_until_closed:!p.hide_results_until_closed}).eq("id",p.id);
          if(error)alert("Could not update results setting: "+error.message);
          await loadAdminPolls();await loadPublicPolls();
        });
        const duplicateBtn=document.createElement("button");duplicateBtn.type="button";duplicateBtn.className="action secondary";duplicateBtn.textContent="Duplicate";
        duplicateBtn.addEventListener("click",async()=>{
          duplicateBtn.disabled=true;
          const {error}=await supabase.from("site_polls").insert({question:p.question,options:p.options,closes_at:null,is_active:true,hide_results_until_closed:p.hide_results_until_closed});
          if(error)alert("Could not duplicate poll: "+error.message);
          await loadAdminPolls();await loadPublicPolls();
        });
        const deleteBtn=document.createElement("button");deleteBtn.type="button";deleteBtn.className="action danger";deleteBtn.textContent="Delete";
        deleteBtn.addEventListener("click",async()=>{
          if(!confirm("Delete this poll and all its votes?"))return;
          deleteBtn.disabled=true;
          const {error}=await supabase.from("site_polls").delete().eq("id",p.id);
          if(error)alert("Could not delete poll: "+error.message);
          await loadAdminPolls();await loadPublicPolls();
        });
        actions.append(closeBtn,visibilityBtn,duplicateBtn,deleteBtn);row.append(info,actions);host.append(row);
      });
    }
    document.getElementById("pollCreateForm").addEventListener("submit",async e=>{
      e.preventDefault();
      if(!supabase||!isSiteAdmin)return;
      const status=document.getElementById("pollAdminStatus");
      const question=document.getElementById("pollQuestion").value.trim();
      const options=document.getElementById("pollOptions").value.split("\n").map(x=>x.trim()).filter(Boolean);
      if(!question||question.length>240){status.textContent="Enter a poll question (1–240 characters).";return;}
      if(options.length<2||options.length>8){status.textContent="Add between 2 and 8 options.";return;}
      const closes=document.getElementById("pollClosesAt").value;
      const {error}=await supabase.from("site_polls").insert({question,options,closes_at:closes?new Date(closes).toISOString():null,hide_results_until_closed:document.getElementById("pollHideResults").checked});
      status.textContent=error?"Could not create poll: "+error.message:"Poll created.";
      if(!error){
         const {error:pushError}=await supabase.functions.invoke("send-announcement-push",{body:{type:"poll",title:"New poll: "+question,body:"A new community poll is available. Cast your vote on Bingus Dingus."}});
         if(pushError)console.warn("Poll was created, but poll notifications could not be sent:",pushError);
         e.target.reset();await loadAdminPolls();await loadPublicPolls();
       }
    });


    let announcementSearchTimer=null;
    document.getElementById("announcementSearch").addEventListener("input",e=>{
      searchQuery=e.target.value.trim().toLowerCase();
      clearTimeout(announcementSearchTimer);
      announcementSearchTimer=setTimeout(()=>loadAnnouncements(),250);
    });
    document.getElementById("categoryFilter").addEventListener("change",e=>{selectedCategory=e.target.value;loadAnnouncements();});
    document.getElementById("previewBtn").addEventListener("click",()=>{
      document.getElementById("previewTitle").textContent=document.getElementById("title").value.trim()||"Untitled announcement";
      document.getElementById("previewBody").textContent=document.getElementById("body").value.trim()||"No message yet.";
      document.getElementById("previewCategory").textContent=document.getElementById("announcementCategory").value||"General";
      const previewMedia=document.getElementById("previewMedia");
      previewMedia.innerHTML="";
      Array.from(document.getElementById("image").files).forEach(file=>{
        const url=URL.createObjectURL(file);
        const type=file.type||"";
        const el=document.createElement(type.startsWith("video/")?"video":type.startsWith("audio/")?"audio":"img");
        el.src=url;
        if(el.tagName==="VIDEO"||el.tagName==="AUDIO"){el.controls=true;el.preload="metadata";if(el.tagName==="VIDEO")el.playsInline=true;}
        else{el.alt=file.name;el.loading="lazy";}
        previewMedia.append(el);
      });
      const preview=document.getElementById("announcementPreview");
      if(typeof preview.showModal==="function")preview.showModal();else preview.setAttribute("open","");
    });
    document.getElementById("closePreview").addEventListener("click",()=>document.getElementById("announcementPreview").close());
    loadAnnouncements();
    loadMusicSettings();


    // Admin live text editor. Text edits are stored in site_settings and
    // broadcast to every connected visitor through Supabase Realtime.
    (() => {
      const settingKey = "site_text_overrides";
      const toggle = document.getElementById("liveTextSelectToggle");
      const revert = document.getElementById("liveTextRevert");
      const status = document.getElementById("liveTextEditorStatus");
      if (!toggle || !revert) return;
      let selecting = false;
      let selectedElement = null;
      let saveTimer = null;
      let overrides = {};
      let applyingRemote = false;
      const originals = new Map();
      const bar = document.createElement("div");
      bar.id = "liveTextEditorBar";
      bar.innerHTML = '<div class="live-text-editor-heading"><strong>Editing page text</strong><button type="button" id="liveTextEditorClose" aria-label="Close editor">×</button></div><textarea id="liveTextEditorInput" rows="2" aria-label="Selected text"></textarea><div class="live-text-editor-actions"><span id="liveTextEditorSaveStatus" role="status">Select a text element.</span><button type="button" class="action" id="liveTextEditorSave">Save text</button></div>';
      document.body.append(bar);
      const editorInput = bar.querySelector("#liveTextEditorInput");
      const editorSave = bar.querySelector("#liveTextEditorSave");
      const saveStatus = bar.querySelector("#liveTextEditorSaveStatus");
      const closeEditor = bar.querySelector("#liveTextEditorClose");
      const blocked = new Set(["SCRIPT","STYLE","NOSCRIPT","SVG","PATH","CANVAS","INPUT","TEXTAREA","SELECT","OPTION"]);
      const eligible = el => {
        if (!el || blocked.has(el.tagName) || el.closest("#liveTextEditorBar,#adminArea,#maintenanceGate,dialog,[contenteditable=true]")) return false;
        if (el.children.length) return false;
        return Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
      };
      const getKey = el => {
        if (el.id) return "#" + CSS.escape(el.id);
        const parts = [];
        let node = el;
        while (node && node !== document.body) {
          const tag = node.tagName.toLowerCase();
          let index = 1;
          for (let sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) if (sib.tagName === node.tagName) index++;
          parts.unshift(tag + ":nth-of-type(" + index + ")");
          node = node.parentElement;
        }
        return "body>" + parts.join(">");
      };
      const rememberOriginal = el => {
        const key = getKey(el);
        if (!originals.has(key)) originals.set(key, el.textContent);
        return key;
      };
      const setElementText = (el, value) => {
        if (!el || !eligible(el)) return;
        el.textContent = value;
      };
      const applyOverrides = data => {
        applyingRemote = true;
        overrides = data && typeof data === "object" && !Array.isArray(data) ? data : {};
        Object.entries(overrides).forEach(([key,value]) => {
          if (typeof value !== "string") return;
          let el = null;
          try { el = key.startsWith("#") ? document.getElementById(key.slice(1)) : document.querySelector(key); } catch {}
          if (!el || !eligible(el)) return;
          rememberOriginal(el);
          setElementText(el, value);
        });
        applyingRemote = false;
      };
      const saveOverrides = async () => {
        if (applyingRemote || !supabase || !isSiteAdmin) return;
        saveStatus.textContent = "Saving and syncing…";
        const {error} = await supabase.from("site_settings").upsert({
          setting_key: settingKey,
          setting_value: JSON.stringify(overrides),
          updated_at: new Date().toISOString()
        }, {onConflict:"setting_key"});
        saveStatus.textContent = error ? "Save failed: " + error.message : "Saved — live for visitors.";
        if (error) console.error("Live text save failed:", error);
      };
      const queueSave = () => {
        clearTimeout(saveTimer);
        saveStatus.textContent = "Unsaved changes…";
        saveTimer = setTimeout(saveOverrides, 450);
      };
      const selectTarget = el => {
        if (selectedElement) selectedElement.classList.remove("bd-live-text-selected");
        selectedElement = el;
        if (!el) return;
        const key = rememberOriginal(el);
        editorInput.value = el.textContent;
        editorInput.disabled = false;
        saveStatus.textContent = "Editing " + key;
        bar.classList.add("visible");
        editorInput.focus();
        editorInput.select();
      };
      const onPagePointer = event => {
        if (!selecting) return;
        const target = event.target instanceof Element ? event.target : event.target.parentElement;
        let el = target;
        while (el && !eligible(el)) el = el.parentElement;
        if (!el) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        selectTarget(el);
      };
      const setMode = value => {
        selecting = value;
        document.body.classList.toggle("bd-live-text-selecting", value);
        toggle.textContent = value ? "Stop selecting text" : "Select text to edit";
        status.textContent = value ? "Selection mode is on. Click a text element anywhere on the page." : "Selection mode is off.";
        if (!value) {
          if (selectedElement) selectedElement.classList.remove("bd-live-text-selected");
          selectedElement = null;
          bar.classList.remove("visible");
        }
      };
      toggle.addEventListener("click", () => setMode(!selecting));
      closeEditor.addEventListener("click", () => { if (selectedElement) selectedElement.classList.remove("bd-live-text-selected"); selectedElement=null; bar.classList.remove("visible"); });
      document.addEventListener("click", onPagePointer, true);
      editorInput.addEventListener("input", () => {
        if (!selectedElement) return;
        const key = rememberOriginal(selectedElement);
        selectedElement.textContent = editorInput.value;
        overrides[key] = editorInput.value;
        queueSave();
      });
      editorSave.addEventListener("click", () => { clearTimeout(saveTimer); saveOverrides(); });
      revert.addEventListener("click", async () => {
        if (!supabase || !isSiteAdmin) { status.textContent = "Log in as admin first."; return; }
        if (!confirm("Revert all custom text edits to the website's original wording?")) return;
        clearTimeout(saveTimer);
        overrides = {};
        originals.forEach((value,key) => {
          let el=null;
          try { el=key.startsWith("#")?document.getElementById(key.slice(1)):document.querySelector(key); } catch {}
          if (el && eligible(el)) el.textContent=value;
        });
        if (selectedElement) selectedElement.classList.remove("bd-live-text-selected");
        selectedElement=null;bar.classList.remove("visible");
        await saveOverrides();
        status.textContent = "All text restored to the original website wording.";
      });
      const loadSaved = async () => {
        if (!supabase) return;
        const {data,error}=await supabase.from("site_settings").select("setting_value").eq("setting_key",settingKey).maybeSingle();
        if (error) { console.warn("Could not load live text overrides:",error); return; }
        if (data?.setting_value) {
          try { applyOverrides(typeof data.setting_value==="string"?JSON.parse(data.setting_value):data.setting_value); } catch(e) { console.warn("Invalid live text overrides:",e); }
        }
      };
      const start = () => {
        if (!supabase) return;
        loadSaved();
        supabase.channel("live-site-text-overrides")
          .on("postgres_changes",{event:"*",schema:"public",table:"site_settings",filter:"setting_key=eq."+settingKey},payload=>{
            if (payload.eventType==="DELETE") applyOverrides({});
            else if (payload.new?.setting_value) {
              try { applyOverrides(typeof payload.new.setting_value==="string"?JSON.parse(payload.new.setting_value):payload.new.setting_value); } catch {}
            }
          }).subscribe();
      };
      const waitForClient = () => {
        if (supabase) { start(); return; }
        setTimeout(waitForClient,500);
      };
      waitForClient();
    })();


    const SUPABASE_URL = "https://rpihduffjazxxgzaalvd.supabase.co";
    const SUPABASE_ANON_KEY = "sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQXW";

    const DISCORD_USER_ID = "1373579197208985742";

    // Lightweight decorative snowfall; respects reduced-motion preferences.
    (() => {
      const canvas = document.getElementById("snowCanvas");
      const ctx = canvas && canvas.getContext("2d");
      if (!ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      let width = 0, height = 0, flakes = [];
      const amount = Math.min(110, Math.max(35, Math.floor(window.innerWidth / 12)));
      function resizeSnow() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = width + "px";
        canvas.style.height = height + "px";
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        flakes = Array.from({ length: amount }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: Math.random() * 2.1 + 0.6,
          speed: Math.random() * 1.15 + 0.65,
          drift: (Math.random() - 0.5) * 0.45,
          opacity: Math.random() * 0.55 + 0.2
        }));
      }
      let lastSnowFrame = 0;
      let snowFrame = 0;
      function drawSnow(timestamp = 0) {
        snowFrame = 0;
        if (document.hidden) return;
        if (timestamp - lastSnowFrame < 16.67) {
          snowFrame = requestAnimationFrame(drawSnow);
          return;
        }
        lastSnowFrame = timestamp;
        ctx.clearRect(0, 0, width, height);
        for (const flake of flakes) {
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255," + flake.opacity + ")";
          ctx.fill();
          flake.y += flake.speed;
          flake.x += flake.drift + Math.sin(flake.y * 0.012) * 0.18;
          if (flake.y > height + 5) {
            flake.y = -5;
            flake.x = Math.random() * width;
          }
          if (flake.x < -5) flake.x = width + 5;
          if (flake.x > width + 5) flake.x = -5;
        }
        snowFrame = requestAnimationFrame(drawSnow);
      }
      resizeSnow();
      window.addEventListener("resize", resizeSnow, { passive: true });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          if (snowFrame) cancelAnimationFrame(snowFrame);
          snowFrame = 0;
        } else {
          lastSnowFrame = 0;
          if (!snowFrame) snowFrame = requestAnimationFrame(drawSnow);
        }
      });
      snowFrame = requestAnimationFrame(drawSnow);
    })();

    const VISITOR_ID_KEY = "bd_visitor_id";
    const visitorId = localStorage.getItem(VISITOR_ID_KEY) || crypto.randomUUID();
    localStorage.setItem(VISITOR_ID_KEY, visitorId);
    let visitorBanState = { checked: false, banned: false };
    const visitorBanPromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      try {
        const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/is_visitor_banned", {
          method: "POST",
          headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ p_visitor_id: visitorId }),
          signal: controller.signal
        });
        if (!response.ok) throw new Error("Ban status unavailable");
        visitorBanState.banned = await response.json() === true;
      } catch (error) {
        console.warn("Could not verify visitor ban:", error);
      } finally {
        clearTimeout(timeout);
        visitorBanState.checked = true;
      }
      return visitorBanState;
    })();
    let isSiteAdmin = false;
    async function applyVisitorBanState() {
      const state = await visitorBanPromise;
      if (!state.banned) return false;
      document.querySelectorAll(".visitor-interaction").forEach(el => el.classList.add("hidden"));
      document.querySelectorAll(".visitor-ban-notice").forEach(el => el.classList.remove("hidden"));
      return true;
    }
    let allAnnouncements = [];
    let searchQuery = "";
    let selectedCategory = "";
    let currentAudioUrl = "";
    let entryWasClicked = false;
    const audioEl = document.getElementById("siteAudio");
    const audioCard = document.getElementById("musicCard");
    const audioPlayBtn = document.getElementById("audioPlayBtn");
    const audioVolume = document.getElementById("audioVolume");
    const musicTitle = document.getElementById("musicTitle");
    const musicArtist = document.getElementById("musicArtist");
    const musicAdminStatus = document.getElementById("musicAdminStatus");
    function formatAudioTime(seconds){
      if(!Number.isFinite(seconds)||seconds<0)return "0:00";
      const mins=Math.floor(seconds/60),secs=Math.floor(seconds%60);
      return mins+":"+String(secs).padStart(2,"0");
    }
    function updateAudioPlayState(){
      const playing=!audioEl.paused&&!audioEl.ended;
      audioPlayBtn.classList.toggle("is-playing",playing);
      audioPlayBtn.setAttribute("aria-label",playing?"Pause audio":"Play audio");
      audioCard.classList.toggle("is-playing",playing);
      audioStopBtn?.classList.toggle("is-stopped",!playing);
    }
    const audioTrackIcon=document.getElementById("audioTrackIcon");
    function renderAudioFile(url,name,author,iconUrl){
      if(!url||!/^https:\/\//i.test(url)){
        currentAudioUrl="";audioEl.pause();audioEl.removeAttribute("src");audioEl.load();audioCard.classList.add("hidden");return;
      }
      const changed=url!==currentAudioUrl;currentAudioUrl=url;
      if(changed){audioEl.pause();audioEl.src=url;audioEl.loop=true;audioEl.load();}
      musicTitle.textContent=(name||"Now playing").replace(/\.[^.]+$/,"");
      musicArtist.textContent=author||"Bingus Dingus";
      if(audioTrackIcon){if(iconUrl){audioTrackIcon.src=iconUrl;audioTrackIcon.hidden=false;}else{audioTrackIcon.removeAttribute("src");audioTrackIcon.hidden=true;}}
      audioCard.classList.remove("hidden");updateAudioPlayState();
      if(changed&&document.body.classList.contains("bd-entered"))audioEl.play().catch(error=>console.info("Browser did not allow audio autoplay:",error));
    }
    async function loadMusicSettings(){
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=in.(music_audio_url,music_audio_name,music_track_title,music_track_author,music_track_icon_url)&select=setting_key,setting_value",{
          headers:{apikey:SUPABASE_ANON_KEY,Accept:"application/json"},cache:"no-store"
        });
        if(!response.ok)throw new Error("Audio settings unavailable");
        const rows=await response.json(),settings=Object.fromEntries(rows.map(row=>[row.setting_key,row.setting_value]));
        renderAudioFile(settings.music_audio_url,settings.music_track_title||settings.music_audio_name,settings.music_track_author,settings.music_track_icon_url);
        if(entryWasClicked&&settings.music_audio_url)audioEl.play().catch(error=>console.info("Audio autoplay needs a tap:",error));
      }catch(error){console.warn("Could not load site audio:",error);}
    }
    async function loadMusicSettingsIntoAdmin(){
      if(!supabase)return;
      try{
        const {data,error}=await supabase.from("site_settings").select("setting_key,setting_value").in("setting_key",["music_audio_url","music_audio_name","music_track_title","music_track_author","music_track_icon_url"]);
        if(error)throw error;
        const settings=Object.fromEntries((data||[]).map(row=>[row.setting_key,row.setting_value]));
        const titleInput=document.getElementById("musicTrackTitle"),authorInput=document.getElementById("musicTrackAuthor");
        if(titleInput)titleInput.value=settings.music_track_title||((settings.music_audio_name||"").replace(/\.[^.]+$/,""));
        if(authorInput)authorInput.value=settings.music_track_author||"Bingus Dingus";
        if(musicAdminStatus)musicAdminStatus.textContent=settings.music_audio_name?"Current audio: "+settings.music_audio_name:"No audio uploaded.";
      }catch(error){console.warn("Could not load admin audio settings:",error);}
    }
    audioPlayBtn.addEventListener("click",async()=>{
      if(!audioEl.src)return;
      try{if(audioEl.paused)await audioEl.play();else audioEl.pause();}
      catch(error){console.warn("Audio playback was blocked:",error);}
      updateAudioPlayState();
    });
    audioEl.addEventListener("play",updateAudioPlayState);
    audioEl.addEventListener("pause",updateAudioPlayState);
    audioEl.addEventListener("ended",updateAudioPlayState);
    const audioBackBtn=document.getElementById("audioBackBtn");
    const audioForwardBtn=document.getElementById("audioForwardBtn");
    const audioStopBtn=document.getElementById("audioStopBtn");
    function seekAudioBy(seconds){
      if(!audioEl.src||!Number.isFinite(audioEl.duration))return;
      const end=Number.isFinite(audioEl.duration)?audioEl.duration:audioEl.currentTime+seconds;
      audioEl.currentTime=Math.max(0,Math.min(end,audioEl.currentTime+seconds));
    }
    audioBackBtn?.addEventListener("click",()=>seekAudioBy(-10));
    audioForwardBtn?.addEventListener("click",()=>seekAudioBy(10));
    audioStopBtn?.addEventListener("click",async()=>{
      if(!audioEl.src)return;
      if(audioEl.paused||audioEl.ended){
        try{audioEl.currentTime=0;await audioEl.play();}
        catch(error){console.warn("Audio playback could not start:",error);}
      }else{
        audioEl.pause();
        try{audioEl.currentTime=0;}catch(_){}
      }
      updateAudioPlayState();
    });
    if(audioVolume){
      const applyAudioVolume=()=>{
        const value=Math.min(1,Math.max(0,Number(audioVolume.value)));
        if(Number.isFinite(value))audioEl.volume=value;
        audioVolume.setAttribute("aria-valuenow",String(audioEl.volume));
      };
      audioVolume.addEventListener("input",applyAudioVolume);
      audioVolume.addEventListener("change",applyAudioVolume);
      audioVolume.addEventListener("pointerup",applyAudioVolume);
      audioVolume.addEventListener("keyup",applyAudioVolume);
      audioEl.addEventListener("volumechange",()=>{
        if(document.activeElement!==audioVolume)audioVolume.value=String(audioEl.volume);
        audioVolume.setAttribute("aria-valuenow",String(audioEl.volume));
      });
      audioVolume.value="0.8";
      audioEl.volume=0.8;
      audioVolume.setAttribute("aria-valuenow","0.8");
    }
    // The entry-screen click is a real user gesture, allowing audible playback
    // on browsers that block autoplay before interaction.
    document.getElementById("bdEnterGate")?.addEventListener("click",()=>{
      entryWasClicked=true;
      if(audioEl.src)audioEl.play().catch(error=>console.info("Browser did not allow audio autoplay:",error));
    },{once:true});
    document.getElementById("saveMusicBtn").addEventListener("click",async()=>{
      const file=document.getElementById("siteAudioFile").files[0];
      const iconFile=document.getElementById("musicTrackIcon").files[0];
      const trackTitle=document.getElementById("musicTrackTitle").value.trim();
      const trackAuthor=document.getElementById("musicTrackAuthor").value.trim();
      const button=document.getElementById("saveMusicBtn");
      if(!file){if(musicAdminStatus)musicAdminStatus.textContent="Choose an MP3, OGG, or WAV file first.";return;}
      const extension=(file.name.split(".").pop()||"").toLowerCase();
      const allowed=["mp3","ogg","wav"];
      if(!allowed.includes(extension)){if(musicAdminStatus)musicAdminStatus.textContent="Only MP3, OGG, and WAV files are supported.";return;}
      if(file.size>50*1024*1024){if(musicAdminStatus)musicAdminStatus.textContent="Audio files must be 50 MB or smaller.";return;}
      button.disabled=true;
      if(musicAdminStatus)musicAdminStatus.textContent="Uploading audio...";
      let stageTimer;
      const stage=(message)=>{if(musicAdminStatus)musicAdminStatus.textContent=message;};
      const withTimeout=(promise,ms,label)=>Promise.race([
        promise,
        new Promise((_,reject)=>setTimeout(()=>reject(new Error(label+" timed out. Check your connection and try again.")),ms))
      ]);
      try{
        stage("Connecting to storage...");
        const client=await withTimeout(initializeAdminSdk(),20000,"Supabase connection");
        if(!client)throw new Error("Admin connection is unavailable.");
        const path="site-audio/"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
        const contentType=extension==="mp3"?"audio/mpeg":extension==="ogg"?"audio/ogg":"audio/wav";
        stage("Uploading audio (0%)...");
        let uploadPercent=0;
        stageTimer=setInterval(()=>{uploadPercent=Math.min(95,uploadPercent+1);stage("Uploading audio... "+uploadPercent+"% (estimate)");},1800);
        const {error:uploadError}=await withTimeout(client.storage.from("announcements").upload(path,file,{upsert:false,contentType}),120000,"Audio upload");
        clearInterval(stageTimer);stageTimer=null;
        if(uploadError)throw uploadError;
        const url=client.storage.from("announcements").getPublicUrl(path).data.publicUrl;
        let iconUrl="";
        if(iconFile){
          if(!["image/png","image/jpeg","image/webp"].includes(iconFile.type))throw new Error("Track icon must be PNG, JPG, or WebP.");
          if(iconFile.size>5*1024*1024)throw new Error("Track icon must be 5 MB or smaller.");
          stage("Uploading track icon...");
          const iconExt=(iconFile.name.split(".").pop()||"png").toLowerCase(),iconPath="site-audio-icons/"+Date.now()+"-cover."+iconExt;
          const {error:iconError}=await withTimeout(client.storage.from("announcements").upload(iconPath,iconFile,{upsert:false,contentType:iconFile.type}),60000,"Track icon upload");
          if(iconError)throw iconError;
          iconUrl=client.storage.from("announcements").getPublicUrl(iconPath).data.publicUrl;
        }else{
          const {data:existing}=await client.from("site_settings").select("setting_value").eq("setting_key","music_track_icon_url").maybeSingle();
          iconUrl=existing?.setting_value||"";
        }
        const displayTitle=trackTitle||file.name.replace(/\.[^.]+$/,""),displayAuthor=trackAuthor||"Bingus Dingus",stamp=new Date().toISOString();
        stage("Saving audio settings...");
        const {error:saveError}=await withTimeout(client.from("site_settings").upsert([
          {setting_key:"music_audio_url",setting_value:url,updated_at:stamp},
          {setting_key:"music_audio_name",setting_value:file.name,updated_at:stamp},
          {setting_key:"music_track_title",setting_value:displayTitle,updated_at:stamp},
          {setting_key:"music_track_author",setting_value:displayAuthor,updated_at:stamp},
          {setting_key:"music_track_icon_url",setting_value:iconUrl,updated_at:stamp}
        ],{onConflict:"setting_key"}),30000,"Saving audio settings");
        if(saveError)throw saveError;
        renderAudioFile(url,displayTitle,displayAuthor,iconUrl);
        document.getElementById("siteAudioFile").value="";document.getElementById("musicTrackIcon").value="";
        stage("Audio and track details saved.");
      }catch(error){
        console.error("Could not upload site audio:",error);
        if(musicAdminStatus)musicAdminStatus.textContent="Upload failed: "+(error.message||"check storage permissions and try again.");
      }finally{if(stageTimer)clearInterval(stageTimer);button.disabled=false;}
    });
    document.getElementById("removeMusicBtn").addEventListener("click",async()=>{
      const button=document.getElementById("removeMusicBtn");
      button.disabled=true;
      if(musicAdminStatus)musicAdminStatus.textContent="Removing audio...";
      try{
        const client=await initializeAdminSdk();
        if(!client)throw new Error("Admin connection is unavailable.");
        const {error}=await client.from("site_settings").upsert([
          {setting_key:"music_audio_url",setting_value:"",updated_at:new Date().toISOString()},
          {setting_key:"music_audio_name",setting_value:"",updated_at:new Date().toISOString()},
          {setting_key:"music_track_title",setting_value:"",updated_at:new Date().toISOString()},
          {setting_key:"music_track_author",setting_value:"",updated_at:new Date().toISOString()},
          {setting_key:"music_track_icon_url",setting_value:"",updated_at:new Date().toISOString()}
        ],{onConflict:"setting_key"});
        if(error)throw error;
        renderAudioFile("","","","");
        if(musicAdminStatus)musicAdminStatus.textContent="Site audio removed.";
      }catch(error){if(musicAdminStatus)musicAdminStatus.textContent="Could not remove audio: "+(error.message||"check admin permissions.");}
      finally{button.disabled=false;}
    });
    loadMusicSettings();
    let activityStartedAt = null;
    let activityTimer = null;
    function updateActivityElapsed(){
      const el=document.getElementById("discordActivity");
      if(!activityStartedAt||!el.dataset.baseText)return;
      const seconds=Math.max(0,Math.floor((Date.now()-activityStartedAt)/1000));
      const hours=Math.floor(seconds/3600),minutes=Math.floor((seconds%3600)/60);
      el.textContent=el.dataset.baseText+" · "+(hours?hours+"h "+minutes+"m":minutes+"m");
    }
    let discordStatusSince=null;
    let discordStatusValue="";
    function renderDiscordPresence(data) {
      const name = document.getElementById("discordName");
      const statusText = document.getElementById("discordStatus");
      const activityText = document.getElementById("discordActivity");
      const avatar = document.getElementById("discordAvatar");
      const statusDot = document.getElementById("discordStatusDot");
        const user = data.discord_user || {};
        name.textContent = user.global_name || user.display_name || user.username || "Discord user";
        if (user.avatar) {
          const format = user.avatar.startsWith("a_") ? "gif" : "png";
          avatar.src = "https://cdn.discordapp.com/avatars/" + DISCORD_USER_ID + "/" + user.avatar + "." + format + "?size=256";
        } else {
          const defaultIndex = user.discriminator && user.discriminator !== "0"
            ? Number(user.discriminator) % 5
            : Number((BigInt(DISCORD_USER_ID) >> 22n) % 6n);
          avatar.src = "https://cdn.discordapp.com/embed/avatars/" + defaultIndex + ".png";
        }
        const status = data.discord_status || "offline";
        statusDot.className = "discord-status-dot " + (["online","idle","dnd"].includes(status) ? status : "offline");
        const labels = { online: "Online", idle: "Idle", dnd: "Do Not Disturb", offline: "Offline" };
        statusText.textContent = labels[status] || "Offline";
        if(status!==discordStatusValue){discordStatusValue=status;discordStatusSince=["online","idle","dnd"].includes(status)?Date.now():null;}
        if(discordStatusSince){const mins=Math.floor((Date.now()-discordStatusSince)/60000);statusText.textContent+=" · "+(mins<60?mins+"m":Math.floor(mins/60)+"h "+mins%60+"m");}
        const game = (data.activities || []).find(item => item.type === 0);
        const custom = (data.activities || []).find(item =>
          item.type === 4 && item.state &&
          !/thinking about what to do|tharatiopointvr/i.test(item.state)
        );
        if(activityTimer)clearInterval(activityTimer);
        activityStartedAt=null;
        if (game) {
          activityText.dataset.baseText = "Playing " + game.name + (game.details ? " · " + game.details : "") + (game.state ? " · " + game.state : "");
          activityStartedAt=game.timestamps&&game.timestamps.start?Number(game.timestamps.start):null;
        } else if (data.listening_to_spotify && data.spotify) {
          activityText.dataset.baseText = "Listening to " + data.spotify.song + " by " + data.spotify.artist;
          activityStartedAt=data.spotify.timestamps&&data.spotify.timestamps.start?Number(data.spotify.timestamps.start):null;
        } else if (custom) {
          activityText.dataset.baseText = custom.state;
        } else {
          activityText.dataset.baseText = "No activity";
        }
        activityText.textContent=activityText.dataset.baseText;
        if(activityStartedAt){updateActivityElapsed();activityTimer=setInterval(updateActivityElapsed,30000);}
    }

    async function updateDiscordProfile() {
      try {
        const response = await fetch("https://api.lanyard.rest/v1/users/" + DISCORD_USER_ID, { cache: "no-store" });
        if (!response.ok) throw new Error("Discord presence unavailable");
        const result = await response.json();
        if (!result.success || !result.data) throw new Error("Discord presence unavailable");
        renderDiscordPresence(result.data);
      } catch (error) {
        document.getElementById("discordName").textContent = "Discord profile";
        document.getElementById("discordStatus").textContent = "Presence unavailable";
        document.getElementById("discordActivity").textContent = "Join the Lanyard Discord server and enable presence sharing to show live status and activity.";
        document.getElementById("discordStatusDot").className = "discord-status-dot offline";
        document.getElementById("discordLink").href = "https://discord.com/users/" + DISCORD_USER_ID;
      }
    }

    // Load once over REST, then keep the profile synchronized through Lanyard's WebSocket.
    updateDiscordProfile();

    let lanyardSocket = null;
    let lanyardHeartbeat = null;
    let lanyardReconnect = null;
    let lanyardStopped = false;

    function stopLanyardTimers() {
      if (lanyardHeartbeat) clearInterval(lanyardHeartbeat);
      if (lanyardReconnect) clearTimeout(lanyardReconnect);
      lanyardHeartbeat = null;
      lanyardReconnect = null;
    }

    function connectLanyard() {
      if (lanyardStopped) return;
      stopLanyardTimers();

      try {
        lanyardSocket = new WebSocket("wss://api.lanyard.rest/socket");
      } catch (error) {
        lanyardReconnect = setTimeout(connectLanyard, 5000);
        return;
      }

      lanyardSocket.addEventListener("message", (event) => {
        let packet;
        try { packet = JSON.parse(event.data); } catch { return; }

        // Lanyard OP 1: server hello; begin heartbeat and identify this user.
        if (packet.op === 1) {
          const interval = Number(packet.d && packet.d.heartbeat_interval) || 30000;
          if (lanyardHeartbeat) clearInterval(lanyardHeartbeat);
          lanyardHeartbeat = setInterval(() => {
            if (lanyardSocket && lanyardSocket.readyState === WebSocket.OPEN) {
              lanyardSocket.send(JSON.stringify({ op: 3 }));
            }
          }, interval);
          lanyardSocket.send(JSON.stringify({
            op: 2,
            d: { subscribe_to_id: DISCORD_USER_ID }
          }));
          return;
        }

        // Lanyard OP 0: initial presence or a live presence update.
        if (packet.op === 0 && packet.d) {
          renderDiscordPresence(packet.d);
        }
      });

      lanyardSocket.addEventListener("close", () => {
        stopLanyardTimers();
        if (!lanyardStopped) lanyardReconnect = setTimeout(connectLanyard, 5000);
      });

      lanyardSocket.addEventListener("error", () => {
        try { lanyardSocket.close(); } catch {}
      });
    }

    // Reconnect automatically if the browser restores the tab after being suspended.
    connectLanyard();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && (!lanyardSocket || lanyardSocket.readyState > WebSocket.OPEN)) {
        connectLanyard();
      }
    });
    window.addEventListener("beforeunload", () => {
      lanyardStopped = true;
      stopLanyardTimers();
      if (lanyardSocket) lanyardSocket.close();
    });

    const posts = document.getElementById("posts");
    const adminArea = document.getElementById("adminArea");
    const loginPanel = document.getElementById("loginPanel");
    const dashboard = document.getElementById("dashboard");
    const loginStatus = document.getElementById("loginStatus");
    const postStatus = document.getElementById("postStatus");

    let supabase = null;
    let announcementChannel = null;
    const ANNOUNCEMENTS_PER_PAGE=8;
    let announcementPage=0;
    let announcementHasMore=true;
    let announcementLoading=false;
    let adminSdkPromise = null;

    async function initializeAdminSdk() {
      if (supabase) return supabase;
      if (adminSdkPromise) return adminSdkPromise;

      adminSdkPromise = import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")
        .then((supabaseModule) => {
          if (typeof supabaseModule.createClient !== "function") {
            throw new Error("The Supabase module loaded, but createClient was missing.");
          }

          supabase = supabaseModule.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true
            }
          });

          supabase.auth.getSession().then(({ data }) => {
            if (data.session) checkAdmin(data.session);
          }).catch(error => console.error("Could not restore admin session:", error));

          supabase.auth.onAuthStateChange((_event, session) => {
            if (session) checkAdmin(session);
            else {
              isSiteAdmin = false;
              stuffUploadPanel.classList.add("hidden");
              loginPanel.classList.remove("hidden");
              dashboard.classList.add("hidden");
            }
          });

          return supabase;
        })
        .catch((error) => {
          adminSdkPromise = null;
          console.error("Supabase module import failed:", error);
          throw new Error("Could not load Supabase for admin login: " + (error.message || "unknown error"));
        });

      return adminSdkPromise;
    }

    function setStatus(element, message) {
      element.textContent = message;
    }

    function showLogin() {
      adminArea.classList.remove("hidden");
      loginPanel.classList.remove("hidden");
      dashboard.classList.add("hidden");
    }

    function hideAdmin() {
      adminArea.classList.add("hidden");
    }

    async function checkAdmin(session) {
      if (!session) {
        loginPanel.classList.remove("hidden");
        dashboard.classList.add("hidden");
        return;
      }

      const { data, error } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (error || !data) {
        await supabase.auth.signOut();
        isSiteAdmin = false;
        stuffUploadPanel.classList.add("hidden");
        loginPanel.classList.remove("hidden");
        dashboard.classList.add("hidden");
        setStatus(loginStatus, "This account is not an administrator.");
        return;
      }

      loginPanel.classList.add("hidden");
      dashboard.classList.remove("hidden");
      isSiteAdmin = true;
      loadAdminPosts();
      loadAdminPolls();
      loadVisitorBans();
      loadMusicSettingsIntoAdmin();
      loadSocialLinksIntoAdmin();
      loadProfileBackgroundIntoAdmin();
      loadAnalytics();
      loadExtraAdminTools();
      loadAdminSuggestions();
      stuffUploadPanel.classList.remove("hidden");
      stuffLoaded=false;
      if(!document.getElementById("stuffTabPanel").hidden)loadStuffFiles(true);
      const statusInput=document.getElementById("statusMessage");
      fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.status_message&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY}}).then(r=>r.json()).then(rows=>statusInput.value=rows[0]?.setting_value||"").catch(()=>{});
    }


    (() => {
      const gate=document.getElementById("bdEnterGate");
      const subtitle=document.getElementById("bdEnterSubtitle");
      const settingInput=document.getElementById("entrySubtitleSetting");
      if(!gate)return;
      const enter=()=>{
        if(document.body.classList.contains("bd-entered"))return;
        document.body.classList.add("bd-entered");
        gate.classList.add("is-leaving");
        window.setTimeout(()=>gate.remove(),650);
      };
      gate.addEventListener("click",enter);
      gate.addEventListener("keydown",event=>{
        if(event.key==="Enter"||event.key===" "){event.preventDefault();enter();}
      });
      const loadSubtitle=async()=>{
        try{
          const response=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.entry_subtitle&select=setting_value&limit=1",{
            headers:{apikey:SUPABASE_ANON_KEY,Accept:"application/json"},cache:"no-store"
          });
          if(!response.ok)return;
          const rows=await response.json();
          const value=rows[0]?.setting_value;
          if(typeof value==="string"&&value.trim()&&subtitle)subtitle.textContent=value.trim().slice(0,100);
          if(settingInput)settingInput.value=typeof value==="string"?value:"stay a while, it’s raining";
        }catch(error){console.warn("Could not load entry subtitle:",error);}
      };
      loadSubtitle();
      const saveButton=document.getElementById("saveEntrySubtitleBtn");
      const saveStatus=document.getElementById("entrySubtitleStatus");
      if(saveButton&&settingInput){
        saveButton.addEventListener("click",async()=>{
          const value=settingInput.value.trim().slice(0,100);
          saveButton.disabled=true;
          if(saveStatus)saveStatus.textContent="Saving...";
          try{
            const client=await initializeAdminSdk();
            if(!client)throw new Error("Admin connection is unavailable.");
            const {error}=await client.from("site_settings").upsert(
              {setting_key:"entry_subtitle",setting_value:value},
              {onConflict:"setting_key"}
            );
            if(error)throw error;
            if(subtitle)subtitle.textContent=value;
            if(saveStatus)saveStatus.textContent="Entry subtitle saved.";
          }catch(error){
            console.warn("Could not save entry subtitle:",error);
            if(saveStatus)saveStatus.textContent="Could not save entry subtitle. Check admin permissions.";
          }finally{saveButton.disabled=false;}
        });
      }
    })();


    (() => {
      const targets=[document.querySelector(".discord-card")].filter(Boolean);
      if(!targets.length)return;
      let tx=0,ty=0,x=0,y=0,raf=0;
      function animate(){
        x+=(tx-x)*.16;y+=(ty-y)*.16;
        targets.forEach(el=>{el.style.setProperty("--pointer-x",x.toFixed(2)+"px");el.style.setProperty("--pointer-y",y.toFixed(2)+"px");el.style.setProperty("--pointer-tilt-x",(x/28*6).toFixed(2)+"deg");el.style.setProperty("--pointer-tilt-y",(-y/28*6).toFixed(2)+"deg");});
        if(Math.abs(tx-x)>.08||Math.abs(ty-y)>.08)raf=requestAnimationFrame(animate);else raf=0;
      }
      function move(e){
        const card=targets[0];
        const rect=card.getBoundingClientRect();
        const cx=rect.left+rect.width/2;
        const cy=rect.top+rect.height/2;
        const dx=e.clientX-cx;
        const dy=e.clientY-cy;
        const nearestX=Math.max(rect.left,Math.min(e.clientX,rect.right));
        const nearestY=Math.max(rect.top,Math.min(e.clientY,rect.bottom));
        const distance=Math.hypot(e.clientX-nearestX,e.clientY-nearestY);
        const range=170;
        if(distance>range){
          tx=0;ty=0;
        }else{
          const strength=1-(distance/range);
          tx=Math.max(-1,Math.min(1,dx/Math.max(1,rect.width*.8)))*18*strength;
          ty=Math.max(-1,Math.min(1,dy/Math.max(1,rect.height*.8)))*18*strength;
        }
        if(!raf)raf=requestAnimationFrame(animate);
      }
      function reset(){tx=0;ty=0;if(!raf)raf=requestAnimationFrame(animate);}
      window.addEventListener("pointermove",move,{passive:true});
      document.addEventListener("pointermove",move,{passive:true});
      window.addEventListener("pointerleave",reset,{passive:true});
      window.addEventListener("blur",reset);
    })();
    document.body.classList.add("custom-cursor");
    (() => {
      const cursor=document.getElementById("customCursor");
      let targetX=innerWidth/2,targetY=innerHeight/2,currentX=targetX,currentY=targetY,frame=0;
      function animateCursor(){
        frame=0;currentX+=(targetX-currentX)*0.28;currentY+=(targetY-currentY)*0.28;
        cursor.style.left=currentX+"px";cursor.style.top=currentY+"px";
        if(Math.abs(targetX-currentX)>0.15||Math.abs(targetY-currentY)>0.15)frame=requestAnimationFrame(animateCursor);
      }
      document.addEventListener("pointermove",e=>{
        targetX=e.clientX;targetY=e.clientY;
        if(!frame)frame=requestAnimationFrame(animateCursor);
      },{passive:true});
      document.addEventListener("pointerleave",()=>{cursor.style.display="none";});
      document.addEventListener("pointerenter",()=>{cursor.style.display="block";});
    })();

    async function refreshVisitorCount(){
      const output=document.getElementById("visitorCount");
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/page_visits?select=visitor_id",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!response.ok)throw new Error("Visitor count request failed: "+response.status);
        const rows=await response.json();
        output.textContent=new Set(rows.map(row=>row.visitor_id).filter(Boolean)).size.toLocaleString();
      }catch(error){output.textContent="—";console.warn("Visitor counter unavailable:",error);}
    }
    async function trackVisit(){
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/page_visits",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({visitor_id:visitorId})});
        if(!response.ok)throw new Error("Visit record request failed: "+response.status);
      }catch(error){console.warn("Could not record visit:",error);}
      await refreshVisitorCount();
    }
    // Record a visit once per tab session, but always load the current total.
    const visitSessionKey="bd_visit_recorded";
    if(!sessionStorage.getItem(visitSessionKey)){
      sessionStorage.setItem(visitSessionKey,"1");
      trackVisit();
    }else{
      refreshVisitorCount();
    }

    // Online member presence: each browser refreshes its heartbeat, and stale
    // heartbeats expire from the count automatically.
    async function updateOnlineMembers() {
      const count = document.getElementById("liveMemberCount");
      try {
        const heartbeat = await fetch(SUPABASE_URL + "/rest/v1/online_members?on_conflict=visitor_id", {
          method: "POST",
          headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ visitor_id: visitorId, last_seen: new Date().toISOString() }),
          cache: "no-store"
        });
        if (!heartbeat.ok) throw new Error("Online member table is not configured");
        const cutoff = new Date(Date.now() - 75000).toISOString();
        const response = await fetch(SUPABASE_URL + "/rest/v1/online_members?select=visitor_id&last_seen=gt." + encodeURIComponent(cutoff), {
          headers: { apikey: SUPABASE_ANON_KEY, Accept: "application/json" },
          cache: "no-store"
        });
        if (!response.ok) throw new Error("Could not read online members");
        const members = await response.json();
        count.textContent = members.length.toLocaleString();
      } catch (error) {
        count.textContent = "—";
        console.warn("Live member count unavailable:", error);
      }
    }
    updateOnlineMembers();
    const onlineHeartbeatTimer=setInterval(()=>{
      if(!document.hidden)updateOnlineMembers();
    },30000);
    document.addEventListener("visibilitychange",()=>{
      if(!document.hidden)updateOnlineMembers();
    });

    async function loadSocialLinks(){
      const settings=["social_github","social_youtube","social_tiktok","social_spotify"];
      const icons={
        social_github:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.1c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15 1 .1.76 2.45 3.73 1.74.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.11-1.45 3.05-1.15 3.05-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.29-2.61 5.23-5.1 5.51.4.35.75 1.03.75 2.08v3.08c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/></svg>',
        social_youtube:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.12C19.55 3.56 12 3.56 12 3.56s-7.55 0-9.4.52A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.12c1.85.52 9.4.52 9.4.52s7.55 0 9.4-.52a3 3 0 0 0 2.1-2.12A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.55 15.56V8.44L15.82 12l-6.27 3.56Z"/></svg>',
        social_tiktok:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.55v13.67a2.9 2.9 0 0 1-2.9 2.74 2.9 2.9 0 1 1 2.9-2.9c0-.2-.02-.4-.05-.6V11.3a6.47 6.47 0 1 0 3.6 5.8V9.94a8.36 8.36 0 0 0 4.9 1.57V7.96a4.85 4.85 0 0 1-1.13-.27Z"/></svg>',
        social_spotify:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C5.372 0 0 5.372 0 12s5.372 12 12 12 12-5.372 12-12S18.628 0 12 0Zm5.503 17.316a.75.75 0 0 1-1.032.249c-2.827-1.728-6.386-2.119-10.581-1.161a.75.75 0 1 1-.334-1.462c4.589-1.047 8.525-.597 11.698 1.342.36.22.472.69.249 1.032Zm1.47-3.27a.938.938 0 0 1-1.29.309c-3.236-1.99-8.17-2.566-11.994-1.404a.938.938 0 1 1-.545-1.794c4.371-1.326 9.8-.684 13.52 1.6.44.27.579.85.309 1.289Zm.126-3.405C15.218 8.28 8.795 8.068 5.075 9.196a1.125 1.125 0 1 1-.653-2.153c4.27-1.296 11.37-1.046 15.858 1.618a1.125 1.125 0 0 1-1.181 1.98Z"/></svg>'
      };
      const wrap=document.getElementById("socialLinks");
      try{
        const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=in.("+settings.join(",")+")&select=setting_key,setting_value",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!r.ok)return;
        const rows=await r.json();wrap.innerHTML="";
        settings.forEach(key=>{
          const value=rows.find(row=>row.setting_key===key)?.setting_value||(key==="social_youtube"?"https://www.youtube.com/@63FDD":key==="social_spotify"?"https://open.spotify.com/user/31dwrw5gzzmfxacmjk4nri4vhm6i":"");
          if(!value)return;
          try{
            const url=new URL(value);
            if(url.protocol!=="https:"||!["github.com","www.github.com","youtube.com","www.youtube.com","m.youtube.com","tiktok.com","www.tiktok.com","open.spotify.com"].includes(url.hostname))return;
            const a=document.createElement("a");a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label",key.replace("social_",""));a.title=key.replace("social_","");a.innerHTML=icons[key];wrap.append(a);
          }catch(e){}
        });
      }catch(e){console.warn("Could not load social links:",e);}
    }
    loadSocialLinks();

    function applyProfileBackground(url){
      const value=typeof url==="string"?url.trim():"";
      const existingVideo=document.getElementById("profileBackgroundVideo");
      if(existingVideo)existingVideo.remove();
      if(value){
        try{
          const parsed=new URL(value);
          if(parsed.protocol!=="https:"||parsed.hostname!=="rpihduffjazxxgzaalvd.supabase.co")return;
          const isVideo=/\.mp4$/i.test(parsed.pathname);
          if(isVideo){
            document.documentElement.style.removeProperty("--profile-background");
            const video=document.createElement("video");
            video.id="profileBackgroundVideo";
            video.src=parsed.href;
            video.autoplay=true;
            video.muted=true;
            video.loop=true;
            video.playsInline=true;
            video.setAttribute("aria-hidden","true");
            Object.assign(video.style,{position:"fixed",inset:"0",width:"100%",height:"100%",objectFit:"cover",zIndex:"-1",pointerEvents:"none"});
            document.documentElement.style.backgroundColor="#101010";
            document.body.style.backgroundColor="transparent";
            document.body.prepend(video);
            video.play().catch(()=>{});
          }else{
            document.documentElement.style.setProperty("--profile-background",'url("'+parsed.href+'")');
            document.body.style.removeProperty("background-color");
          }
          document.body.classList.add("has-profile-background");
        }catch(e){console.warn("Invalid profile background URL:",e);}
      }else{
        document.documentElement.style.removeProperty("--profile-background");
        document.documentElement.style.removeProperty("background-color");
        document.body.style.removeProperty("background-color");
        document.body.classList.remove("has-profile-background");
      }
    }

    async function loadProfileBackground(){
      try{
        const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.profile_background_url&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!r.ok)return;
        const rows=await r.json();
        applyProfileBackground(rows[0]?.setting_value||"");
      }catch(e){console.warn("Could not load profile background:",e);}
    }

    async function loadProfileBackgroundIntoAdmin(){
      if(!supabase)return;
      const {data,error}=await supabase.from("site_settings").select("setting_value").eq("setting_key","profile_background_url").maybeSingle();
      if(error){console.warn("Could not load current background:",error);return;}
      if(data?.setting_value){
        applyProfileBackground(data.setting_value);
      }else{
      }
    }

    document.getElementById("uploadProfileBackgroundBtn").addEventListener("click",async()=>{
      const file=document.getElementById("profileBackgroundFile").files[0];
      const button=document.getElementById("uploadProfileBackgroundBtn");
      if(!supabase){console.warn("Log in first.");return;}
      if(!file)return;
      const name=file.name.toLowerCase();
      const isPng=file.type==="image/png"||name.endsWith(".png");
      const isGif=file.type==="image/gif"||name.endsWith(".gif");
      const isMp4=file.type==="video/mp4"||name.endsWith(".mp4");
      if(!isPng&&!isGif&&!isMp4){console.warn("Choose a PNG, GIF, or MP4 file.");return;}
      if((isPng||isGif)&&file.size>25*1024*1024){console.warn("Images and GIFs must be 25 MB or smaller.");return;}
      if(isMp4&&file.size>100*1024*1024){console.warn("MP4 videos must be 100 MB or smaller.");return;}
      button.disabled=true;
      try{
        const extension=isMp4?"mp4":isGif?"gif":"png";
        const contentType=isMp4?"video/mp4":isGif?"image/gif":"image/png";
        const path="site-backgrounds/"+crypto.randomUUID()+"."+extension;
        const {error:uploadError}=await supabase.storage.from("announcements").upload(path,file,{upsert:false,contentType});
        if(uploadError)throw uploadError;
        const publicUrl=supabase.storage.from("announcements").getPublicUrl(path).data.publicUrl;
        const {error:saveError}=await supabase.from("site_settings").upsert({setting_key:"profile_background_url",setting_value:publicUrl,updated_at:new Date().toISOString()},{onConflict:"setting_key"});
        if(saveError)throw saveError;
        applyProfileBackground(publicUrl);
        document.getElementById("profileBackgroundFile").value="";
      }catch(error){console.warn("Could not upload background:",error);}
      finally{button.disabled=false;}
    });

    document.getElementById("removeProfileBackgroundBtn").addEventListener("click",async()=>{
      if(!supabase){out.textContent="Log in first.";return;}
      const {error}=await supabase.from("site_settings").upsert({setting_key:"profile_background_url",setting_value:"",updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      if(error){console.warn("Could not remove background:",error);return;}
      applyProfileBackground("");
    });

    loadProfileBackground();

    async function loadSocialLinksIntoAdmin(){
      if(!supabase)return;
      const keys=["social_github","social_youtube","social_tiktok","social_spotify"];
      const ids=["githubUrl","youtubeUrl","tiktokUrl","spotifyProfileUrl"];
      const {data,error}=await supabase.from("site_settings").select("setting_key,setting_value").in("setting_key",keys);
      if(error)return;
      ids.forEach((id,index)=>{const row=(data||[]).find(item=>item.setting_key===keys[index]);document.getElementById(id).value=row?.setting_value||(keys[index]==="social_youtube"?"https://www.youtube.com/@63FDD":keys[index]==="social_spotify"?"https://open.spotify.com/user/31dwrw5gzzmfxacmjk4nri4vhm6i":"");});
    }
    document.getElementById("saveSocialsBtn").addEventListener("click",async()=>{
      if(!supabase)return;
      const fields=[["social_github","githubUrl","github.com"],["social_youtube","youtubeUrl","youtube.com"],["social_tiktok","tiktokUrl","tiktok.com"],["social_spotify","spotifyProfileUrl","open.spotify.com"]];
      const values=[];
      for(const [key,id,host] of fields){
        const raw=document.getElementById(id).value.trim();
        if(!raw){values.push({setting_key:key,setting_value:"",updated_at:new Date().toISOString()});continue;}
        try{const u=new URL(raw);if(u.protocol!=="https:"||!(u.hostname===host||u.hostname==="www."+host)){throw new Error();}values.push({setting_key:key,setting_value:u.href,updated_at:new Date().toISOString()});}
        catch(e){document.getElementById("socialsStatus").textContent="Enter a valid HTTPS "+host+" link.";return;}
      }
      const {error}=await supabase.from("site_settings").upsert(values,{onConflict:"setting_key"});
      document.getElementById("socialsStatus").textContent=error?"Could not save: "+error.message:"Social links updated.";
      if(!error)loadSocialLinks();
    });

    async function loadSiteStatus(){
      try{const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.status_message&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});if(r.ok){const rows=await r.json();document.getElementById("siteStatus").textContent=rows[0]?.setting_value||"";}}
      catch(e){}
    }
    loadSiteStatus();
    async function refreshMaintenanceMode(){try{const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.maintenance_mode&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});if(!r.ok)return;const rows=await r.json();const active=rows[0]?.setting_value==="true";maintenanceNotice.classList.toggle("hidden",!active);posts.classList.toggle("hidden",active);}catch(e){}}
    refreshMaintenanceMode();
    document.getElementById("saveStatusBtn").addEventListener("click",async()=>{
      const value=document.getElementById("statusMessage").value.trim();const out=document.getElementById("statusSaveResult");
      if(!supabase){out.textContent="Log in first.";return;}
      const {error}=await supabase.from("site_settings").upsert({setting_key:"status_message",setting_value:value,updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      out.textContent=error?"Could not save: "+error.message:"Status updated.";if(!error)loadSiteStatus();
    });

    async function loadAnalytics(){
      const panel=document.getElementById("activityDashboard")||document.getElementById("analyticsPanel");
      if(!panel)return;
      if(!supabase){panel.textContent="Dashboard unavailable: admin connection is not ready.";return;}
      panel.textContent="Loading dashboard...";
      const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error("Supabase request timed out after 15 seconds. Check the Supabase project and network connection.")),15000));
      try{
        const results=await Promise.race([Promise.all([
          supabase.from("page_visits").select("visitor_id,created_at"),
          supabase.from("announcements").select("id",{count:"exact",head:true}),
          supabase.from("announcement_views").select("id",{count:"exact",head:true}),
          supabase.from("announcement_comments").select("id",{count:"exact",head:true}),
          supabase.from("announcement_comment_reports").select("id",{count:"exact",head:true})
        ]),timeout]);
        const [visits,posts,views,comments,reports]=results;
        if(visits.error)throw visits.error;
        const rows=visits.data||[];
        const unique=new Set(rows.map(x=>x.visitor_id)).size;
        const today=rows.filter(x=>new Date(x.created_at)>new Date(Date.now()-86400000)).length;
        panel.replaceChildren();
        [["Unique visitors",unique],["Visits (24h)",today],["Announcements",posts.error?"—":posts.count??0],["Announcement views",views.error?"—":views.count??0],["Comments",comments.error?"—":comments.count??0],["Open reports",reports.error?"—":reports.count??0]].forEach(([label,value])=>{
          const m=document.createElement("div");m.className="metric";m.textContent=label;
          const n=document.createElement("strong");n.textContent=value;m.append(n);panel.append(m);
        });
      }catch(e){
        panel.textContent="Dashboard error: "+(e.message||"Unknown error");
        console.warn("Activity dashboard failed:",e);
      }
    }

    function renderAnnouncementText(value){
      const escaped=String(value).replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
      return escaped.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*(.+?)\*/g,"<em>$1</em>").replace(/\[(.{1,120})\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\n/g,"<br>");
    }
    async function recordAnnouncementView(id){
      try{await fetch(SUPABASE_URL+"/rest/v1/announcement_views?on_conflict=announcement_id,visitor_id",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify({announcement_id:String(id),visitor_id:visitorId})});
      const r=await fetch(SUPABASE_URL+"/rest/v1/rpc/get_announcement_view_count",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:JSON.stringify({p_announcement_id:String(id)}),cache:"no-store"});if(!r.ok)return null;return Number(await r.json());}catch(e){return null;}
    }
    const catBounceSounds=Array.from({length:10},()=>{const audio=new Audio("/assets/cat-bounce.mp3");audio.preload="auto";return audio;});
    let catBounceSoundIndex=0,catBounceSoundUnlocked=false;
    const unlockCatBounceSound=()=>{catBounceSoundUnlocked=true;};
    document.addEventListener("pointerdown",unlockCatBounceSound,{once:true});
    document.addEventListener("keydown",unlockCatBounceSound,{once:true});
    function playCatBounceSound(){
      if(!catBounceSoundUnlocked)return;
      const audio=catBounceSounds[catBounceSoundIndex++%catBounceSounds.length];
      try{audio.currentTime=0;const playback=audio.play();if(playback)playback.catch(()=>{});}catch(e){}
    }

    const EVENT_SETTING_KEY="site_event";
    let activeSiteEvents=new Set();
    let activeBouncingCatsId=null;
    let bouncingCatsLayer=null;
    let bouncingCatsFrame=null;
    let bouncingCatsExpiryTimer=null;
    let activeBouncingCatsExpiresAt=null;
    function clearBouncingCats(){
      if(bouncingCatsExpiryTimer)clearTimeout(bouncingCatsExpiryTimer);
      bouncingCatsExpiryTimer=null;
      if(bouncingCatsFrame)cancelAnimationFrame(bouncingCatsFrame);
      bouncingCatsFrame=null;
      if(bouncingCatsLayer){if(bouncingCatsLayer._resizeHandler)window.removeEventListener("resize",bouncingCatsLayer._resizeHandler);bouncingCatsLayer.remove();}
      bouncingCatsLayer=null;
    }
    function applySiteEvent(raw){
      let event={events:[]};
      try{event=typeof raw==="string"?JSON.parse(raw):raw||event;}catch(e){}
      const rawModes=Array.isArray(event?.events)?event.events:(event?.mode&&event.mode!=="off"?[event.mode]:[]);
      let modes=rawModes.map(mode=>mode==="tornado"?"bouncing-cats":mode);
      activeBouncingCatsExpiresAt=Number(event?.expiresAt)||null;
      if(modes.includes("bouncing-cats")&&activeBouncingCatsExpiresAt){
        const remaining=activeBouncingCatsExpiresAt-Date.now();
        if(remaining<=0){modes=modes.filter(mode=>mode!=="bouncing-cats");activeBouncingCatsExpiresAt=null;}
        else bouncingCatsExpiryTimer=setTimeout(()=>{
          const remainingModes=[...activeSiteEvents].filter(mode=>mode!=="bouncing-cats");
          applySiteEvent({...event,events:remainingModes,expiresAt:null});
        },remaining);
      }
      activeSiteEvents=new Set(modes.filter(mode=>mode==="rainbow"||mode==="bouncing-cats"));
      const countInput=document.getElementById("bouncingCatsCount");
      if(countInput&&Number.isFinite(Number(event.count)))countInput.value=String(Math.max(1,Math.min(10000,Number(event.count))));
      document.body.classList.toggle("rainbow-event",activeSiteEvents.has("rainbow"));
      document.documentElement.classList.toggle("rainbow-event",activeSiteEvents.has("rainbow"));
      if(activeSiteEvents.has("bouncing-cats")){
        const eventId=String(event.id||"legacy-bouncing-cats");
        const requestedCount=Math.max(1,Math.min(10000,Number.parseInt(event.count,10)||72));
        if(bouncingCatsLayer&&bouncingCatsLayer.dataset.eventId===eventId&&Number(bouncingCatsLayer.dataset.count)===requestedCount)return;
        clearBouncingCats();
        activeBouncingCatsId=eventId;
        const canvas=document.createElement("canvas");
        canvas.className="bouncing-cat-cubes";
        canvas.dataset.eventId=eventId;
        canvas.dataset.count=String(requestedCount);
        canvas.setAttribute("aria-hidden","true");
        canvas.style.position="fixed";
        canvas.style.inset="0";
        canvas.style.width="100%";
        canvas.style.height="100%";
        canvas.style.pointerEvents="none";
        canvas.style.zIndex="999";
        bouncingCatsLayer=canvas;
        const ctx=canvas.getContext("2d",{alpha:true});
        const icon=new Image();
        icon.src="/cat-icon.svg?v=bouncing-cats";
        const count=requestedCount;
        const cubes=Array.from({length:count},()=> {
          const size=32+Math.random()*32;
          return {size,x:Math.random()*Math.max(1,innerWidth-size),y:Math.random()*Math.max(1,innerHeight-size),vx:(Math.random()<.5?-1:1)*(1.2+Math.random()*2.4),vy:(Math.random()<.5?-1:1)*(1.2+Math.random()*2.4)};
        });
        document.documentElement.append(canvas);
        let width=0,height=0,lastFrame=0,lastSound=0;
        const resize=()=>{
          width=innerWidth;height=innerHeight;
          canvas.width=Math.max(1,Math.floor(width));
          canvas.height=Math.max(1,Math.floor(height));
        };
        resize();
        canvas._resizeHandler=resize;
        window.addEventListener("resize",resize,{passive:true});
        const bounce=(timestamp)=>{
          if(!bouncingCatsLayer||!activeSiteEvents.has("bouncing-cats"))return;
          bouncingCatsFrame=requestAnimationFrame(bounce);
          if(document.hidden||timestamp-lastFrame<33)return;
          const delta=lastFrame?Math.min(2,(timestamp-lastFrame)/16.67):1;
          lastFrame=timestamp;
          ctx.clearRect(0,0,width,height);
          let bounced=false;
          if(icon.complete&&icon.naturalWidth){
            for(const cube of cubes){
              cube.x+=cube.vx*delta;cube.y+=cube.vy*delta;
              if(cube.x<=0){cube.x=0;cube.vx=Math.abs(cube.vx);bounced=true;}
              else if(cube.x+cube.size>=width){cube.x=Math.max(0,width-cube.size);cube.vx=-Math.abs(cube.vx);bounced=true;}
              if(cube.y<=0){cube.y=0;cube.vy=Math.abs(cube.vy);bounced=true;}
              else if(cube.y+cube.size>=height){cube.y=Math.max(0,height-cube.size);cube.vy=-Math.abs(cube.vy);bounced=true;}
              ctx.drawImage(icon,cube.x,cube.y,cube.size,cube.size);
            }
          }
          if(bounced&&timestamp-lastSound>120){playCatBounceSound();lastSound=timestamp;}
        };
        bouncingCatsFrame=requestAnimationFrame(bounce);
      }else{
        clearBouncingCats();
        activeBouncingCatsId=null;
      }
    }
    async function loadSiteEvent(){
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq."+EVENT_SETTING_KEY+"&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!response.ok)return;
        const rows=await response.json();
        if(rows[0])applySiteEvent(rows[0].setting_value);
      }catch(error){console.warn("Could not load active site event:",error);}
    }
    async function setSiteEvent(mode,enabled){
      if(!supabase||!isSiteAdmin)return;
      const buttonIds=["startRainbowEvent","stopRainbowEvent","startBouncingCatsEvent","stopBouncingCatsEvent"];
      buttonIds.forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=true;});
      const modes=new Set(activeSiteEvents);
      if(enabled){
        modes.add(mode);
        // Starting Rainbow is a clean start; a previously saved cat-cube event
        // must not unexpectedly carry over. Starting cubes afterward still
        // allows both effects to run together.
        if(mode==="rainbow")modes.delete("bouncing-cats");
      }else modes.delete(mode);
      const countInput=document.getElementById("bouncingCatsCount");
      const count=Math.max(1,Math.min(10000,Number.parseInt(countInput?.value,10)||72));
      const expiresAt=modes.has("bouncing-cats")
        ?(mode==="bouncing-cats"&&enabled?Date.now()+10000:activeBouncingCatsExpiresAt)
        :null;
      const event={events:[...modes],count,id:modes.has("bouncing-cats")?(activeBouncingCatsId||crypto.randomUUID()):null,expiresAt};
      const {error}=await supabase.from("site_settings").upsert({setting_key:EVENT_SETTING_KEY,setting_value:JSON.stringify(event),updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      buttonIds.forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=false;});
      const status=document.getElementById("eventStatus");
      if(error){status.textContent="Could not update event: "+error.message;return;}
      applySiteEvent(event);
      status.textContent=event.events.length?("Active events: "+event.events.map(x=>x==="rainbow"?"rainbow":"cat cubes").join(" + ")+"."):"";
    }
    document.getElementById("startRainbowEvent").addEventListener("click",()=>setSiteEvent("rainbow",true));
    document.getElementById("stopRainbowEvent").addEventListener("click",()=>setSiteEvent("rainbow",false));
    document.getElementById("startBouncingCatsEvent").addEventListener("click",()=>{const requested=Math.max(1,Number.parseInt(document.getElementById("bouncingCatsCount")?.value,10)||72);if(requested>2000&&!confirm(`You are about to show ${requested.toLocaleString()} cat cubes. This may significantly slow down browsers. Continue?`))return;setSiteEvent("bouncing-cats",true);});
    document.getElementById("stopBouncingCatsEvent").addEventListener("click",()=>setSiteEvent("bouncing-cats",false));
    loadSiteEvent();

    async function loadExtraAdminTools(){
      if(!supabase||!isSiteAdmin)return;
      const toggle=document.getElementById("maintenanceToggle");
      try{const {data,error}=await supabase.from("site_settings").select("setting_value").eq("setting_key","maintenance_mode").maybeSingle();if(!error)toggle.checked=data?.setting_value==="true";}catch(e){}
      toggle.onchange=async()=>{const {error}=await supabase.from("site_settings").upsert({setting_key:"maintenance_mode",setting_value:String(toggle.checked),updated_at:new Date().toISOString()},{onConflict:"setting_key"});document.getElementById("maintenanceStatus").textContent=error?"Could not update: "+error.message:(toggle.checked?"Maintenance mode enabled.":"Maintenance mode disabled.");if(!error)refreshMaintenanceMode();};
      const eventRow=await supabase.from("site_settings").select("setting_value").eq("setting_key",EVENT_SETTING_KEY).maybeSingle();if(!eventRow.error&&eventRow.data)applySiteEvent(eventRow.data.setting_value);
      const [drafts,scheduled,reports,history]=await Promise.all([
        supabase.from("announcement_drafts").select("*").order("updated_at",{ascending:false}),
        supabase.from("announcements").select("id,title,scheduled_at").not("scheduled_at","is",null).order("scheduled_at"),
        supabase.from("announcement_comment_reports").select("id,comment_id,reason,details,created_at").order("created_at",{ascending:false}).limit(30),
        supabase.from("visitor_ban_history").select("visitor_id,action,reason,changed_at").order("changed_at",{ascending:false}).limit(30)
      ]);
      const show=(id,data,error,format)=>{const el=document.getElementById(id);el.innerHTML="";if(error){el.textContent="";return;}if(!data?.length){el.textContent="Nothing here yet.";return;}data.forEach(item=>{const line=document.createElement("div");line.className="tool-row";line.textContent=format(item);el.append(line);});};
      show("draftList",drafts.data,drafts.error,x=>x.title||"Untitled draft");
      show("scheduleCalendar",scheduled.data,scheduled.error,x=>new Date(x.scheduled_at).toLocaleString()+" — "+x.title);
      show("reportList",reports.data,reports.error,x=>"Comment #"+x.comment_id+" · "+x.reason+" · "+new Date(x.created_at).toLocaleString());
      show("banHistoryList",history.data,history.error,x=>x.action.toUpperCase()+" · "+x.visitor_id+" · "+new Date(x.changed_at).toLocaleString());
    }
    document.getElementById("saveDraftBtn").addEventListener("click",async()=>{
      if(!supabase||!isSiteAdmin){document.getElementById("postStatus").textContent="Log in as admin first.";return;}
      const draft={title:document.getElementById("title").value.trim(),body:document.getElementById("body").value.trim(),category:document.getElementById("announcementCategory").value,scheduled_at:document.getElementById("scheduleAt").value?new Date(document.getElementById("scheduleAt").value).toISOString():null,expires_at:document.getElementById("expiresAt").value?new Date(document.getElementById("expiresAt").value).toISOString():null};
      const {error}=await supabase.from("announcement_drafts").insert(draft);document.getElementById("postStatus").textContent=error?"Could not save draft: "+error.message:"Draft saved.";if(!error)loadExtraAdminTools();
    });
    document.getElementById("loadDraftBtn").addEventListener("click",async()=>{
      if(!supabase||!isSiteAdmin)return;const {data,error}=await supabase.from("announcement_drafts").select("*").order("updated_at",{ascending:false}).limit(1).maybeSingle();if(error||!data){document.getElementById("postStatus").textContent=error?.message||"No saved drafts.";return;}
      document.getElementById("title").value=data.title;document.getElementById("body").value=data.body;document.getElementById("announcementCategory").value=data.category||"General";document.getElementById("scheduleAt").value=data.scheduled_at?new Date(data.scheduled_at).toISOString().slice(0,16):"";document.getElementById("expiresAt").value=data.expires_at?new Date(data.expires_at).toISOString().slice(0,16):"";document.getElementById("postStatus").textContent="Draft loaded.";
    });

    async function loadAnnouncements(append=false) {
      if(announcementLoading)return;
      announcementLoading=true;
      const loadMore=document.getElementById("loadMoreBtn");
      if(!append){announcementPage=0;announcementHasMore=true;posts.innerHTML='<div class="empty">Loading announcements...</div>';}
      loadMore.disabled=true;loadMore.classList.add("hidden");
      try {
        const pageSize=new URLSearchParams(location.search).has("announcement")?1000:ANNOUNCEMENTS_PER_PAGE;
        const from=announcementPage*pageSize;
        const url = SUPABASE_URL +
          "/rest/v1/announcements?select=id,title,body,image_url,media_urls,is_pinned,scheduled_at,expires_at,created_at,category&and=(or(scheduled_at.is.null,scheduled_at.lte." + encodeURIComponent(new Date().toISOString()) + "),or(expires_at.is.null,expires_at.gt." + encodeURIComponent(new Date().toISOString()) + "))" +
          (searchQuery ? "&or=" + encodeURIComponent("(title.ilike.*" + searchQuery.replace(/[(),]/g," ") + "*,body.ilike.*" + searchQuery.replace(/[(),]/g," ") + "*)") : "") +
          (selectedCategory ? "&category=eq." + encodeURIComponent(selectedCategory) : "") +
          "&order=is_pinned.desc,created_at.desc&limit="+pageSize+"&offset="+from+"&apikey=" +
          encodeURIComponent(SUPABASE_ANON_KEY);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);

        let response;
        try {
          response = await fetch(url, {
            method: "GET",
            headers: { "Accept": "application/json" },
            signal: controller.signal,
            cache: "no-store"
          });
        } finally {
          clearTimeout(timeout);
        }

        if (!response.ok) {
          throw new Error("Request failed: " + response.status);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Unexpected response from the announcements service.");
        }

        if (!data.length && !append) {
          posts.innerHTML = '<div class="empty">Nothing announced yet. Check back soon.</div>';
          return;
        }
        announcementHasMore=data.length===pageSize;
        if(!append)posts.innerHTML = "";
        const visibleAnnouncements = data.filter(a => (!searchQuery || (a.title+" "+a.body).toLowerCase().includes(searchQuery)) && (!selectedCategory || (a.category||"General")===selectedCategory));
        const visibleIds = visibleAnnouncements.map(a => a.id);
        let initialReactions = [];
        if (visibleIds.length) {
          try {
            const reactionResponse = await fetch(SUPABASE_URL + "/rest/v1/announcement_reactions?announcement_id=in.(" + visibleIds.map(encodeURIComponent).join(",") + ")&select=announcement_id,visitor_id", { headers: { apikey: SUPABASE_ANON_KEY }, cache: "no-store" });
            if (reactionResponse.ok) initialReactions = await reactionResponse.json();
          } catch (error) { console.warn("Could not load announcement reactions:", error); }
        }

        visibleAnnouncements.forEach((announcement) => {
          const article = document.createElement("article");
          article.className = "post";

          const meta=document.createElement("div");meta.className="post-meta";
          const categoryBadge=document.createElement("span");categoryBadge.className="category-badge";categoryBadge.textContent=announcement.category||"General";meta.append(categoryBadge);
          if(announcement.is_pinned){const badge=document.createElement("span");badge.className="pin-badge";badge.textContent="Pinned";meta.append(badge);}
          const published=document.createElement("time");published.className="post-date";published.dateTime=announcement.created_at;published.textContent=new Date(announcement.created_at).toLocaleDateString();meta.append(published);
          const title=document.createElement("h3");title.textContent=announcement.title;
          const lastSeen=Number(localStorage.getItem("bd_last_seen_at")||0);
          if(lastSeen && new Date(announcement.created_at).getTime()>lastSeen){const badge=document.createElement("span");badge.className="new-badge";badge.textContent="NEW";title.append(badge);}
          const message=document.createElement("p");message.innerHTML=renderAnnouncementText(announcement.body||"");
          article.append(meta,title,message);
          const bookmark=document.createElement("button");bookmark.type="button";bookmark.className="share-btn";const bookmarkKey="bd_bookmarks";const saved=new Set(JSON.parse(localStorage.getItem(bookmarkKey)||"[]").map(String));bookmark.textContent=saved.has(String(announcement.id))?"Saved":"Save";bookmark.setAttribute("aria-label","Save announcement");bookmark.addEventListener("click",()=>{const current=new Set(JSON.parse(localStorage.getItem(bookmarkKey)||"[]").map(String));if(current.has(String(announcement.id))){current.delete(String(announcement.id));bookmark.textContent="Save";}else{current.add(String(announcement.id));bookmark.textContent="Saved";}localStorage.setItem(bookmarkKey,JSON.stringify([...current]));});
          const views=document.createElement("span");views.className="post-stat";views.textContent="Views —";
          recordAnnouncementView(announcement.id).then(count=>{if(count!==null)views.textContent=count+" views";});
          const mediaItems=Array.isArray(announcement.media_urls)&&announcement.media_urls.length
            ? announcement.media_urls
            : (announcement.image_url?[{url:announcement.image_url,type:""}]:[]);
          if(mediaItems.length){
            const grid=document.createElement("div");
            grid.className="media-grid";
            mediaItems.forEach(item=>{
              const mediaUrl=typeof item==="string"?item:item.url;
              const type=typeof item==="object"?(item.type||""):"";
              if(!mediaUrl)return;
              const mediaPath=new URL(mediaUrl,location.href).pathname;
              const path=mediaPath.toLowerCase();
              const fileName=decodeURIComponent(path.split("/").pop()||"download");
              const isAudio=type.startsWith("audio/")||/\.(mp3|wav|m4a|aac|flac|oga|opus)$/.test(path);
              const isVideo=type.startsWith("video/")||/\.(mp4|webm|ogv|mov|m4v|ogg)$/.test(path);
              const isImage=type.startsWith("image/")||/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/.test(path);
              const downloadUrl=new URL(mediaUrl,location.href);
              downloadUrl.searchParams.set("download",fileName);
              if(isAudio||isVideo||isImage){
                const el=document.createElement(isAudio?"audio":isVideo?"video":"img");
                el.src=mediaUrl;
                if(isAudio||isVideo){el.controls=true;el.preload="none";if(isVideo)el.playsInline=true;}
                else{el.alt="Announcement image";el.loading="lazy";el.decoding="async";el.fetchPriority="low";el.style.cursor="zoom-in";el.addEventListener("click",()=>{const d=document.getElementById("imageLightbox");document.getElementById("lightboxImage").src=mediaUrl;d.showModal();});}
                grid.append(el);
              }else{
                const fileLink=document.createElement("a");
                fileLink.className="media-file-link";
                fileLink.href=downloadUrl.href;
                fileLink.textContent="Download "+fileName;
                grid.append(fileLink);
                return;
              }
              const download=document.createElement("a");
              download.className="media-download";
              download.href=downloadUrl.href;
              download.textContent="Download";
              download.setAttribute("aria-label","Download "+fileName);
              grid.append(download);
            });
            article.append(grid);
          }

          const tools=document.createElement("div");tools.className="post-tools";
          const react=document.createElement("button");react.className="reaction-btn visitor-interaction";react.type="button";react.textContent="Like";
          const count=document.createElement("span");count.className="date";count.textContent="Loading likes...";
          async function refreshLikes(){
            try{
              const list=initialReactions.filter(x=>String(x.announcement_id)===String(announcement.id));
              count.textContent="♥ "+list.length;
              react.textContent=list.some(x=>x.visitor_id===visitorId)?"Unlike":"Like";
            }catch(e){count.textContent="";}
          }
          react.addEventListener("click",async()=>{
            react.disabled=true;
            try{
              const check=await fetch(SUPABASE_URL+"/rest/v1/announcement_reactions?announcement_id=eq."+encodeURIComponent(announcement.id)+"&visitor_id=eq."+encodeURIComponent(visitorId),{headers:{apikey:SUPABASE_ANON_KEY}});
              const rows=check.ok?await check.json():[];
              if(rows.length)await fetch(SUPABASE_URL+"/rest/v1/announcement_reactions?announcement_id=eq."+encodeURIComponent(announcement.id)+"&visitor_id=eq."+encodeURIComponent(visitorId),{method:"DELETE",headers:{apikey:SUPABASE_ANON_KEY}});
              else await fetch(SUPABASE_URL+"/rest/v1/announcement_reactions",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({announcement_id:announcement.id,visitor_id:visitorId})});
              initialReactions = initialReactions.filter(x=>!(String(x.announcement_id)===String(announcement.id)&&x.visitor_id===visitorId));
              if(!rows.length) initialReactions.push({announcement_id:announcement.id,visitor_id:visitorId});
              refreshLikes();
            }finally{react.disabled=false;}
          });
          const share=document.createElement("button");share.type="button";share.className="share-btn";share.textContent="Share";
          share.addEventListener("click",async()=>{const u=new URL(location.href);u.searchParams.set("announcement",announcement.id);try{await navigator.clipboard.writeText(u.href);share.textContent="Copied";}catch{share.textContent="Copy unavailable";}setTimeout(()=>share.textContent="Share",1500);});
          tools.append(react,count,share,bookmark,views);article.append(tools);refreshLikes();
          if(visitorBanState.banned){react.classList.add("hidden");const notice=document.createElement("div");notice.className="comment-status visitor-ban-notice";notice.textContent="You are banned from interacting with this website.";tools.append(notice);}
          const comments=document.createElement("section");comments.className="comments";
          const commentsToggle=document.createElement("button");commentsToggle.type="button";commentsToggle.className="action comments-toggle";commentsToggle.textContent="Comments";
          const commentsContent=document.createElement("div");commentsContent.className="comments-content hidden";
          const commentsList=document.createElement("div");commentsList.className="comments-list";
          const commentForm=document.createElement("form");commentForm.className="comment-form visitor-interaction";
          if(visitorBanState.banned)commentForm.classList.add("hidden");
          const nameInput=document.createElement("input");nameInput.type="text";nameInput.maxLength=32;nameInput.placeholder="Name (optional)";
          const commentInput=document.createElement("textarea");commentInput.maxLength=1000;commentInput.required=true;commentInput.placeholder="Write a comment...";
          const commentSubmit=document.createElement("button");commentSubmit.type="submit";commentSubmit.className="action comment-submit";commentSubmit.textContent="Post comment";
          const commentStatus=document.createElement("div");commentStatus.className="comment-status";
          commentForm.append(nameInput,commentInput,commentSubmit,commentStatus);
          commentsContent.append(commentsList,commentForm);comments.append(commentsToggle,commentsContent);article.append(comments);
          let commentsLoaded=false;
          let commentsLoading=false;
          let commentsRefreshTimer=null;
          const commentHeaders={apikey:SUPABASE_ANON_KEY};
          const refreshCommentsLive=()=>{
            if(!commentsLoaded||commentsContent.classList.contains("hidden"))return;
            clearTimeout(commentsRefreshTimer);
            commentsRefreshTimer=setTimeout(()=>loadComments(true),180);
          };
          if(!window.bdCommentRefreshers)window.bdCommentRefreshers=new Map();
          window.bdCommentRefreshers.set(String(announcement.id),refreshCommentsLive);
          // Keep open comment threads fresh even if Supabase Realtime is not enabled.
          // Realtime is the primary update path. Use a slower fallback poll
          // only while the shared Realtime connection is unavailable.
          const commentsPollTimer=setInterval(()=>{
            if(!musicRealtimeConnected&&!document.hidden&&!commentsContent.classList.contains("hidden")&&commentsLoaded&&!commentsLoading&&!commentsContent.contains(document.activeElement)){
              loadComments(true);
            }
          },15000);
          async function sendComment(text,parentId=null,authorName=null){
            const response=await fetch(SUPABASE_URL+"/rest/v1/announcement_comments",{method:"POST",headers:{...commentHeaders,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({announcement_id:String(announcement.id),visitor_id:visitorId,author_name:(authorName??nameInput.value).trim().slice(0,32)||"Guest",body:text,parent_comment_id:parentId})});
            if(!response.ok){const detail=await response.text();throw new Error(detail||"Could not post comment");}
          }
          async function loadComments(silent=false){
            if(commentsLoading)return;
            commentsLoading=true;
            if(!silent)commentsList.innerHTML='<div class="comment-status">Loading comments...</div>';
            try{
              const base=SUPABASE_URL+"/rest/v1/announcement_comments?announcement_id=eq."+encodeURIComponent(announcement.id);
              const [commentsResponse,likesResponse]=await Promise.all([
                fetch(base+"&select=id,parent_comment_id,author_name,body,created_at,visitor_id,is_pinned&order=created_at.asc",{headers:commentHeaders,cache:"no-store"}),
                fetch(SUPABASE_URL+"/rest/v1/announcement_comment_likes?announcement_id=eq."+encodeURIComponent(announcement.id)+"&select=comment_id,visitor_id",{headers:commentHeaders,cache:"no-store"})
              ]);
              if(!commentsResponse.ok)throw new Error("Comments unavailable: "+await commentsResponse.text());
              if(!likesResponse.ok)throw new Error("Comment likes unavailable: "+await likesResponse.text());
              const rows=await commentsResponse.json(),likes=await likesResponse.json();commentsList.innerHTML="";
              const likesByComment=new Map();
              likes.forEach(like=>{const key=String(like.comment_id);if(!likesByComment.has(key))likesByComment.set(key,[]);likesByComment.get(key).push(like.visitor_id);});
              const children=new Map();
              rows.forEach(row=>{const key=row.parent_comment_id==null?"root":String(row.parent_comment_id);if(!children.has(key))children.set(key,[]);children.get(key).push(row);});
              function renderComment(row,depth=0){
                const item=document.createElement("div");item.className="comment";item.style.marginLeft=depth?"16px":"0";
                const head=document.createElement("div");head.className="comment-head";
                const author=document.createElement("span");author.className="comment-name";author.textContent=row.author_name||"Guest";
                const time=document.createElement("time");time.textContent=new Date(row.created_at).toLocaleString();
                head.append(author,time);
                if(row.is_pinned){const pinned=document.createElement("span");pinned.className="pin-badge";pinned.textContent="Pinned";head.append(pinned);}
                const body=document.createElement("div");body.className="comment-body";body.textContent=row.body;
                const actions=document.createElement("div");actions.className="comment-actions";
                const rowLikes=likesByComment.get(String(row.id))||[];
                const liked=rowLikes.includes(visitorId);
                const likeButton=document.createElement("button");likeButton.type="button";likeButton.className="reaction-btn comment-like";likeButton.textContent=(liked?"Liked":"Like")+" ("+rowLikes.length+")";likeButton.disabled=liked;
                likeButton.addEventListener("click",async()=>{
                  likeButton.disabled=true;
                  try{
                    const response=await fetch(SUPABASE_URL+"/rest/v1/announcement_comment_likes",{method:"POST",headers:{...commentHeaders,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({announcement_id:String(announcement.id),comment_id:row.id,visitor_id:visitorId})});
                    if(!response.ok){const detail=await response.text();if(!detail.includes("duplicate key"))throw new Error(detail||"Could not like comment");}
                    await loadComments();
                  }catch(error){likeButton.disabled=false;console.warn(error);alert("Could not like this comment. "+error.message.slice(0,100));}
                });
                const reportButton=document.createElement("button");reportButton.type="button";reportButton.className="reaction-btn";reportButton.textContent="Report";
                const reportForm=document.createElement("form");reportForm.className="comment-form hidden";
                const reportReason=document.createElement("select");reportReason.required=true;
                [["","Select a reason"],["spam","Spam"],["harassment","Harassment or bullying"],["hate","Hate or abusive content"],["inappropriate","Inappropriate content"],["other","Other"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;reportReason.append(option);});
                const reportDetails=document.createElement("textarea");reportDetails.maxLength=500;reportDetails.placeholder="Additional details (optional)";
                const reportSubmit=document.createElement("button");reportSubmit.type="submit";reportSubmit.className="action comment-submit";reportSubmit.textContent="Submit report";
                const reportStatus=document.createElement("div");reportStatus.className="comment-status";
                reportForm.append(reportReason,reportDetails,reportSubmit,reportStatus);
                reportButton.addEventListener("click",()=>reportForm.classList.toggle("hidden"));
                reportForm.addEventListener("submit",async event=>{
                  event.preventDefault();if(!reportReason.value)return;
                  reportSubmit.disabled=true;reportStatus.textContent="Submitting...";
                  try{
                    const response=await fetch(SUPABASE_URL+"/rest/v1/announcement_comment_reports",{method:"POST",headers:{...commentHeaders,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({announcement_id:String(announcement.id),comment_id:row.id,visitor_id:visitorId,reason:reportReason.value,details:reportDetails.value.trim().slice(0,500)||null})});
                    if(!response.ok){const detail=await response.text();if(detail.includes("duplicate key"))throw new Error("You have already reported this comment.");throw new Error(detail||"Could not submit report");}
                    reportStatus.textContent="Report submitted. Thank you.";reportReason.disabled=true;reportDetails.disabled=true;reportSubmit.disabled=true;reportButton.disabled=true;reportButton.textContent="Reported";
                  }catch(error){reportStatus.textContent=error.message.slice(0,160);reportSubmit.disabled=false;}
                });
                const replyButton=document.createElement("button");replyButton.type="button";replyButton.className="reaction-btn";replyButton.textContent="Reply";
                const replyForm=document.createElement("form");replyForm.className="comment-form hidden";
                const replyName=document.createElement("input");replyName.type="text";replyName.maxLength=32;replyName.placeholder="Name (optional)";
                const replyInput=document.createElement("textarea");replyInput.maxLength=1000;replyInput.required=true;replyInput.placeholder="Write a reply...";
                const replySubmit=document.createElement("button");replySubmit.type="submit";replySubmit.className="action comment-submit";replySubmit.textContent="Post reply";
                const replyStatus=document.createElement("div");replyStatus.className="comment-status";
                replyForm.append(replyName,replyInput,replySubmit,replyStatus);
                replyButton.addEventListener("click",()=>replyForm.classList.toggle("hidden"));
                replyForm.addEventListener("submit",async event=>{
                  event.preventDefault();const text=replyInput.value.trim();if(!text)return;
                  replySubmit.disabled=true;replyStatus.textContent="Posting...";
                  try{await sendComment(text,row.id,replyName.value);replyInput.value="";replyName.value="";replyStatus.textContent="";await loadComments();}
                  catch(error){replyStatus.textContent="Could not post reply. "+error.message.slice(0,120);}
                  finally{replySubmit.disabled=false;}
                });
                actions.append(likeButton,replyButton,reportButton);
                if(isSiteAdmin){
                  const adminDetails=document.createElement("details");adminDetails.className="comment-admin-tools";
                  const adminSummary=document.createElement("summary");adminSummary.textContent="Admin actions";
                  const adminActions=document.createElement("div");adminActions.className="comment-admin-actions";
                  const banButton=document.createElement("button");banButton.type="button";banButton.className="reaction-btn";banButton.textContent="Ban visitor";
                  banButton.addEventListener("click",async()=>{const reason=prompt("Reason for banning this visitor (optional):","Abuse of comments");if(reason===null)return;try{await createVisitorBan(row.visitor_id,reason);banButton.textContent="Banned";banButton.disabled=true;}catch(error){alert("Could not ban visitor: "+error.message);}});
                  const pinComment=document.createElement("button");pinComment.type="button";pinComment.className="reaction-btn";pinComment.textContent=row.is_pinned?"Unpin comment":"Pin comment";
                  pinComment.addEventListener("click",async()=>{const {error}=await supabase.from("announcement_comments").update({is_pinned:!row.is_pinned}).eq("id",row.id);if(error)alert("Could not update comment: "+error.message);else loadComments();});
                  const deleteComment=document.createElement("button");deleteComment.type="button";deleteComment.className="reaction-btn";deleteComment.textContent="Delete comment";
                  deleteComment.addEventListener("click",async()=>{if(!confirm("Delete this comment and its replies?"))return;const {error}=await supabase.from("announcement_comments").delete().eq("id",row.id);if(error)alert("Could not delete comment: "+error.message);else loadComments();});
                  adminActions.append(banButton,pinComment,deleteComment);adminDetails.append(adminSummary,adminActions);item.append(adminDetails);
                }
                item.append(head,body,actions,replyForm,reportForm);
                if(visitorBanState.banned){
                  [likeButton,replyButton,reportButton].forEach(button=>button.classList.add("hidden"));
                  replyForm.classList.add("hidden");reportForm.classList.add("hidden");
                }
                (children.get(String(row.id))||[]).forEach(child=>item.append(renderComment(child,depth+1)));
                return item;
              }
              (children.get("root")||[]).forEach(row=>commentsList.append(renderComment(row)));
              if(!rows.length)commentsList.innerHTML='<div class="comment-status">No comments yet.</div>';
              if(visitorBanState.banned){
                commentForm.classList.add("hidden");
                const notice=document.createElement("div");notice.className="comment-status visitor-ban-notice";notice.textContent="You are banned from interacting with this website.";commentsContent.append(notice);
              }
              commentsLoaded=true;commentsToggle.textContent="Comments ("+rows.length+")";
            }catch(error){commentsList.innerHTML='<div class="comment-status">Could not load comments. Check the comments and likes SQL setup.</div>';console.warn(error);}
            finally{commentsLoading=false;}
          }
          commentsToggle.addEventListener("click",()=>{commentsContent.classList.toggle("hidden");if(!commentsContent.classList.contains("hidden")&&!commentsLoaded)loadComments();});
          commentForm.addEventListener("submit",async event=>{
            event.preventDefault();const text=commentInput.value.trim();if(!text)return;
            commentSubmit.disabled=true;commentStatus.textContent="Posting...";
            try{await sendComment(text);commentInput.value="";commentStatus.textContent="";await loadComments();}
            catch(error){commentStatus.textContent="Could not post comment. "+error.message.slice(0,140);}
            finally{commentSubmit.disabled=false;}
          });
          article.dataset.announcementId=announcement.id;
          const READ_IDS_KEY="bd_read_ids";
          const readIds=new Set(JSON.parse(localStorage.getItem(READ_IDS_KEY)||"[]").map(String));
          if(readIds.has(String(announcement.id)))article.classList.add("read");
          article.addEventListener("click",()=>{readIds.add(String(announcement.id));localStorage.setItem(READ_IDS_KEY,JSON.stringify([...readIds]));article.classList.add("read");},{once:true});
          const date = document.createElement("time");
          date.className = "date";
          date.textContent = new Date(announcement.created_at).toLocaleString();
          article.append(date);

          posts.append(article);
        });
        announcementPage++;
        if(!append && data.length){const newest=data.reduce((n,a)=>Math.max(n,new Date(a.created_at).getTime()||0),0);localStorage.setItem("bd_last_seen_at",String(newest));}
        const requestedId=new URLSearchParams(location.search).get("announcement");
        if(requestedId){const target=posts.querySelector('[data-announcement-id="'+CSS.escape(requestedId)+'"]');if(target)target.scrollIntoView({behavior:"smooth",block:"center"});}
        loadMore.classList.toggle("hidden",!announcementHasMore);
      } catch (error) {
        console.error("Announcement loading failed:", error);
        const message = error.name === "AbortError"
          ? "Loading took too long. Please try refreshing."
          : "Could not load announcements. Please refresh to try again.";
        if(!append){posts.innerHTML = '<div class="empty"></div>';posts.firstElementChild.textContent = message;}
      } finally {
        announcementLoading=false;
        loadMore.disabled=false;
        if(announcementHasMore&&posts.children.length)loadMore.classList.remove("hidden");
      }
    }
    document.getElementById("loadMoreBtn").addEventListener("click",()=>loadAnnouncements(true));
    document.getElementById("closeLightbox").addEventListener("click",()=>document.getElementById("imageLightbox").close());
    document.getElementById("imageLightbox").addEventListener("click",e=>{if(e.target.id==="imageLightbox")e.currentTarget.close();});
    const DRAFT_KEY="bd_admin_drafts";
    document.getElementById("saveDraftBtn").addEventListener("click",()=>{const d={title:document.getElementById("title").value,body:document.getElementById("body").value,category:document.getElementById("announcementCategory").value,scheduleAt:document.getElementById("scheduleAt").value,expiresAt:document.getElementById("expiresAt").value};const list=JSON.parse(localStorage.getItem(DRAFT_KEY)||"[]");list.unshift(d);localStorage.setItem(DRAFT_KEY,JSON.stringify(list.slice(0,10)));setStatus(postStatus,"Draft saved in this browser.");});
    document.getElementById("loadDraftBtn").addEventListener("click",()=>{const d=JSON.parse(localStorage.getItem(DRAFT_KEY)||"[]")[0];if(!d){setStatus(postStatus,"No saved draft in this browser.");return;}document.getElementById("title").value=d.title||"";document.getElementById("body").value=d.body||"";document.getElementById("announcementCategory").value=d.category||"General";document.getElementById("scheduleAt").value=d.scheduleAt||"";document.getElementById("expiresAt").value=d.expiresAt||"";setStatus(postStatus,"Latest draft loaded.");});
    document.addEventListener("keydown",e=>{if(e.key==="/"&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();document.getElementById("announcementSearch").focus();}if((e.ctrlKey||e.metaKey)&&e.key==="Enter"&&!dashboard.classList.contains("hidden")){e.preventDefault();document.getElementById("publishBtn").click();}});
    window.addEventListener("focus",()=>{document.title="Bingus Dingus";});
    document.getElementById("adminToggle").addEventListener("click", async () => {
      if (adminArea.classList.contains("hidden")) {
        showLogin();
        adminArea.scrollIntoView({ behavior: "smooth" });
        setStatus(loginStatus, "Loading admin login...");
        try {
          await initializeAdminSdk();
          const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          if (sessionData.session) {
            await checkAdmin(sessionData.session);
          } else {
            showLogin();
            setStatus(loginStatus, "");
          }
        } catch (error) {
          setStatus(loginStatus, error.message);
        }
      } else {
        hideAdmin();
      }
    });


    document.getElementById("loginForm").addEventListener("submit", async (event) => {
      event.preventDefault();

      setStatus(loginStatus, "Signing in...");
      try {
        await initializeAdminSdk();
      } catch (error) {
        setStatus(loginStatus, error.message);
        return;
      }

      const email = document.getElementById("email").value;
      const password = document.getElementById("password").value;

      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        setStatus(loginStatus, error.message);
      }
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
      if (supabase) {
        supabase.auth.signOut();
      }
    });

    document.getElementById("postForm").addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!supabase) return;

      const publishButton = document.getElementById("publishBtn");
      const files=Array.from(document.getElementById("image").files);
      const editingId=document.getElementById("editingId").value;
      const scheduleValue=document.getElementById("scheduleAt").value;
      const allowedTypes=["image/png","image/jpeg","image/webp","image/gif","video/mp4","video/webm","video/ogg","audio/mpeg","audio/mp3","audio/wav","audio/x-wav","audio/ogg","audio/mp4","audio/aac","audio/webm","audio/flac","audio/x-m4a"];
      for(const file of files){
        const ext=file.name.split(".").pop().toLowerCase();
        const valid=allowedTypes.includes(file.type)||/^(jpg|jpeg|png|webp|gif|mp4|webm|ogv|ogg|mp3|wav|m4a|aac|flac)$/.test(ext);
        if(!valid){setStatus(postStatus,"Unsupported file type: "+file.name);return;}
        const large=file.type.startsWith("video/")||file.type.startsWith("audio/")||/^(mp4|webm|ogv|ogg|mp3|wav|m4a|aac|flac)$/.test(ext);
        if(file.size>(large?25:5)*1024*1024){setStatus(postStatus,file.name+" is too large.");return;}
      }

      publishButton.disabled = true;
      publishButton.textContent="Publishing...";
      setStatus(postStatus, "Publishing...");

      try {
        let mediaItems=[];
        if(editingId && files.length===0){
          const {data:existing,error:existingError}=await supabase.from("announcements").select("media_urls,image_url").eq("id",editingId).single();
          if(existingError)throw existingError;
          mediaItems=Array.isArray(existing.media_urls)?existing.media_urls:(existing.image_url?[{url:existing.image_url,type:""}]:[]);
        }
        for(const file of files){
          const ext=file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"")||"bin";
          const fileName=crypto.randomUUID()+"."+ext;
          const {error:uploadError}=await supabase.storage.from("announcements").upload(fileName,file,{upsert:false,contentType:file.type||undefined});
          if(uploadError)throw uploadError;
          mediaItems.push({url:supabase.storage.from("announcements").getPublicUrl(fileName).data.publicUrl,type:file.type||""});
        }
        const title=document.getElementById("title").value.trim();
        const message=document.getElementById("body").value.trim();
        const scheduled_at=scheduleValue?new Date(scheduleValue).toISOString():null;
        const category=document.getElementById("announcementCategory").value||"General";
        const expiresValue=document.getElementById("expiresAt").value;
        const expires_at=expiresValue?new Date(expiresValue).toISOString():null;
        const payload={title,body:message,category,media_urls:mediaItems,scheduled_at,expires_at,image_url:mediaItems.length?(typeof mediaItems[0]==="string"?mediaItems[0]:mediaItems[0].url):null};
        const result=editingId
          ?await supabase.from("announcements").update(payload).eq("id",editingId)
          :await supabase.from("announcements").insert(payload);
        if(result.error)throw result.error;
        if(!editingId&&(!scheduled_at||new Date(scheduled_at)<=new Date())){
          const {error:pushError}=await supabase.functions.invoke("send-announcement-push",{body:{title,body:message}});
          if(pushError)console.warn("Announcement was saved, but background push delivery failed:",pushError);
        }

        event.target.reset();
        document.getElementById("editingId").value="";
        document.getElementById("cancelEditBtn").classList.add("hidden");
        publishButton.textContent="Publish announcement";
        setStatus(postStatus,editingId?"Announcement updated.":"Announcement saved.");
        loadAnnouncements();
        loadAdminPosts();
      } catch (error) {
        setStatus(postStatus, error.message || "Could not publish announcement.");
      } finally {
        publishButton.disabled = false;
        publishButton.textContent=document.getElementById("editingId").value?"Save changes":"Publish announcement";
      }
    });

    async function createVisitorBan(targetVisitorId, reason="") {
      const id=String(targetVisitorId||"").trim();
      if(!id || id.length>80) throw new Error("Enter a valid visitor ID.");
      const {error}=await supabase.from("visitor_bans").upsert({
        visitor_id:id,
        reason:String(reason||"").trim().slice(0,300)||null,
        banned_by:(await supabase.auth.getUser()).data.user?.id||null
      },{onConflict:"visitor_id"});
      if(error)throw error;
      loadVisitorBans();
      return true;
    }
    async function loadVisitorBans() {
      if(!supabase||!isSiteAdmin)return;
      const list=document.getElementById("visitorBanList");
      if(!list)return;
      list.textContent="Loading bans...";
      const {data,error}=await supabase.from("visitor_bans").select("visitor_id,reason,banned_at").order("banned_at",{ascending:false});
      if(error){list.textContent=error.message;return;}
      list.innerHTML="";
      if(!data?.length){list.textContent="No visitors are currently banned.";return;}
      data.forEach(ban=>{
        const row=document.createElement("div");row.className="postrow";
        const info=document.createElement("div");
        const id=document.createElement("strong");id.textContent=ban.visitor_id;
        const detail=document.createElement("small");detail.textContent=(ban.reason||"No reason provided")+" · "+new Date(ban.banned_at).toLocaleString();
        info.append(id,detail);
        const unban=document.createElement("button");unban.type="button";unban.className="action secondary";unban.textContent="Unban";
        unban.addEventListener("click",async()=>{
          unban.disabled=true;
          const {error}=await supabase.from("visitor_bans").delete().eq("visitor_id",ban.visitor_id);
          if(error){alert(error.message);unban.disabled=false;}else loadVisitorBans();
        });
        row.append(info,unban);list.append(row);
      });
    }
    document.getElementById("visitorBanForm").addEventListener("submit",async event=>{
      event.preventDefault();
      const status=document.getElementById("visitorBanStatus");
      const button=event.submitter;
      button.disabled=true;status.textContent="Banning visitor...";
      try{
        await createVisitorBan(document.getElementById("visitorBanId").value,document.getElementById("visitorBanReason").value);
        document.getElementById("visitorBanForm").reset();status.textContent="Visitor banned.";
      }catch(error){status.textContent="Could not ban visitor: "+error.message;}
      finally{button.disabled=false;}
    });
    async function loadAdminPosts() {
      if (!supabase) return;

      const postList = document.getElementById("adminPosts");

      const { data, error } = await supabase
        .from("announcements")
        .select("id,title,body,category,created_at,is_pinned,scheduled_at,expires_at")
        .order("created_at", { ascending: false });

      if (error) {
        postList.textContent = error.message;
        return;
      }

      postList.innerHTML = "";

      if (!data.length) {
        postList.textContent = "No announcements have been published.";
        return;
      }

      data.forEach((announcement) => {
        const row = document.createElement("div");
        row.className = "postrow";

        const info = document.createElement("div");
        const title = document.createElement("strong");
        const date = document.createElement("small");
        const deleteButton = document.createElement("button");
        const actions=document.createElement("div"); actions.className="postrow-actions";
        const editButton=document.createElement("button");
        const pinButton=document.createElement("button");

        title.textContent = announcement.title;
        date.textContent = new Date(announcement.created_at).toLocaleString();
        info.append(title, date);

        editButton.textContent="Edit";
        editButton.className="action secondary";
        editButton.addEventListener("click",()=>{
          document.getElementById("title").value=announcement.title||"";
          document.getElementById("body").value=announcement.body||"";
          document.getElementById("announcementCategory").value=announcement.category||"General";
          document.getElementById("scheduleAt").value=announcement.scheduled_at?new Date(announcement.scheduled_at).toISOString().slice(0,16):"";
          document.getElementById("expiresAt").value=announcement.expires_at?new Date(announcement.expires_at).toISOString().slice(0,16):"";
          document.getElementById("editingId").value=announcement.id;
          document.getElementById("image").value="";
          document.getElementById("publishBtn").textContent="Save changes";
          document.getElementById("cancelEditBtn").classList.remove("hidden");
          document.getElementById("postForm").scrollIntoView({behavior:"smooth"});
        });
        pinButton.textContent=announcement.is_pinned?"Unpin":"Pin";
        pinButton.className="action secondary";
        pinButton.addEventListener("click",async()=>{
          const {error}=await supabase.from("announcements").update({is_pinned:!announcement.is_pinned}).eq("id",announcement.id);
          if(error)alert(error.message);else{loadAdminPosts();loadAnnouncements();}
        });
        deleteButton.textContent = "Delete";
        deleteButton.className = "action danger";

        deleteButton.addEventListener("click", async () => {
          if (!confirm("Delete this announcement?")) return;

          const { error: deleteError } = await supabase
            .from("announcements")
            .delete()
            .eq("id", announcement.id);

          if (deleteError) {
            alert(deleteError.message);
          } else {
            loadAdminPosts();
            loadAnnouncements();
          }
        });

        const historyButton=document.createElement("button");historyButton.textContent="History";historyButton.className="action secondary";
        historyButton.addEventListener("click",async()=>{const {data,error}=await supabase.from("announcement_edits").select("edited_at,previous_data,new_data").eq("announcement_id",String(announcement.id)).order("edited_at",{ascending:false}).limit(20);if(error){alert("Could not load edit history: "+error.message);return;}if(!data.length){alert("No edits recorded for this announcement.");return;}alert(data.map((entry,index)=>{const before=entry.previous_data||{};const after=entry.new_data||{};return (index+1)+". "+new Date(entry.edited_at).toLocaleString()+"\nTitle: "+(before.title||"")+" → "+(after.title||"")+"\nMessage: "+(before.body||"").slice(0,180)+" → "+(after.body||"").slice(0,180);}).join("\n\n"));});
        actions.append(editButton,pinButton,historyButton,deleteButton);
        row.append(info,actions);
        postList.append(row);
      });
    }

    document.getElementById("cancelEditBtn").addEventListener("click",()=>{
      document.getElementById("postForm").reset();
      document.getElementById("editingId").value="";
      document.getElementById("publishBtn").textContent="Publish announcement";
      document.getElementById("cancelEditBtn").classList.add("hidden");
    });
    let notificationPermissionRequested=false;
    let announcementAudioContext=null;
    let announcementSoundBuffer=null;
    let announcementSoundLoading=null;
    
    function unlockAnnouncementSound(){
      const AudioContextClass=window.AudioContext||window.webkitAudioContext;
      if(!AudioContextClass)return;
      if(!announcementAudioContext)announcementAudioContext=new AudioContextClass();
      if(announcementAudioContext.state==="suspended")announcementAudioContext.resume().catch(()=>{});
      if(!announcementSoundLoading){
        announcementSoundLoading=fetch("/assets/notification-sound.20261204.b64").then(response=>{if(!response.ok)throw new Error("Sound file unavailable");return response.text();}).then(encoded=>{const binary=atob(encoded.trim());const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return announcementAudioContext.decodeAudioData(bytes.buffer);}).then(buffer=>{announcementSoundBuffer=buffer;}).catch(error=>console.warn("Could not load announcement sound:",error));
      }
    }
    async function playAnnouncementSound(){
      if(!announcementAudioContext)unlockAnnouncementSound();
      if(!announcementAudioContext)return;
      try{
        if(announcementAudioContext.state==="suspended")await announcementAudioContext.resume();
        if(!announcementSoundBuffer&&announcementSoundLoading)await announcementSoundLoading;
        if(!announcementSoundBuffer||announcementAudioContext.state!=="running")return;
        const source=announcementAudioContext.createBufferSource();
        source.buffer=announcementSoundBuffer;
        source.connect(announcementAudioContext.destination);
        source.start();
      }catch(error){
        console.warn("Could not play announcement sound:",error);
      }
    }
    const PUSH_VAPID_PUBLIC_KEY="BLbXyQy3dOB_RkBJj1hze33KFarOBmsfOu_809TP1l6qp4WUSqDWDFpMemPcIXp_oJjB9yTfr9BQkiQdSXYKsVk";
    function pushKeyBytes(value){
      const padding="=".repeat((4-value.length%4)%4);
      const raw=atob((value+padding).replace(/-/g,"+").replace(/_/g,"/"));
      return Uint8Array.from(raw,ch=>ch.charCodeAt(0));
    }
    async function enablePushNotifications(){
      const button=document.getElementById("notificationToggle");
      const status=document.getElementById("notificationStatus");
      button.disabled=true;
      try{
        if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window))throw new Error("This browser does not support background push notifications.");
        let permission=Notification.permission;
        if(permission==="default")permission=await Notification.requestPermission();
        if(permission!=="granted")throw new Error(permission==="denied"?"Notifications are blocked in browser settings.":"Notification permission wasn't granted.");
        const registration=await navigator.serviceWorker.register("/sw.js",{scope:"/"});
        await navigator.serviceWorker.ready;
        let subscription=await registration.pushManager.getSubscription();
        if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushKeyBytes(PUSH_VAPID_PUBLIC_KEY)});
        const details=subscription.toJSON();
        const {error:saveError}=await supabase.from("push_subscriptions").upsert({
          visitor_id:visitorId,
          endpoint:details.endpoint,
          p256dh:details.keys.p256dh,
          auth:details.keys.auth
        },{onConflict:"endpoint",ignoreDuplicates:true});
        if(saveError)throw saveError;
        button.textContent="Notifications enabled";
        status.textContent="Background notifications are enabled on this device.";
      }catch(error){
        button.disabled=false;
        button.textContent=Notification.permission==="granted"?"Finish enabling notifications":"Enable notifications";
        status.textContent=error.message||"Could not enable push notifications.";
        console.warn("Push notification setup failed:",error);
      }
    }
    function syncNotificationButton(){
      const button=document.getElementById("notificationToggle");
      const status=document.getElementById("notificationStatus");
      if(!button)return;
      if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window)){
        button.textContent="Notifications unavailable";button.disabled=true;
        status.textContent="This browser does not support background push notifications.";
      }else if(Notification.permission==="denied"){
        button.textContent="Notifications blocked";button.disabled=true;
        status.textContent="Notifications are blocked in your browser settings.";
      }else if(Notification.permission==="granted"){
        button.textContent="Finish enabling notifications";button.disabled=false;
        status.textContent="Allow this device to receive announcements in the background.";
      }else{
        button.textContent="Enable notifications";button.disabled=false;
        status.textContent="Get announcement notifications, even when this website is closed.";
      }
      button.addEventListener("click",enablePushNotifications);
    }
    window.addEventListener("pointerdown",unlockAnnouncementSound,{once:true});
    window.addEventListener("keydown",unlockAnnouncementSound,{once:true});
    syncNotificationButton();
    let musicRealtimeConnected=false;
    let musicFallbackTimer=null;
    function startAnnouncementUpdates() {
      if (!supabase || announcementChannel) return;

      announcementChannel = supabase
        .channel("public-announcements-live")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "announcements" },
          (payload) => {
            loadAnnouncements();
            if(!dashboard.classList.contains("hidden"))loadAdminPosts();
            if(payload.eventType==="INSERT"){
              const item=payload.new||{};
              if(!item.scheduled_at||new Date(item.scheduled_at)<=new Date()){
                playAnnouncementSound();
                document.title="New announcement · Bingus Dingus";
                // Background delivery is handled by Web Push through the service worker.
              }
            }
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "site_settings", filter: "setting_key=eq.site_event" },
          (payload) => {
            if(payload.eventType==="DELETE"){applySiteEvent({mode:"off"});return;}
            if(payload.new&&payload.new.setting_value)applySiteEvent(payload.new.setting_value);
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "site_settings", filter: "setting_key=eq.music_audio_url" },
          () => { loadMusicSettings(); }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "announcement_comments" },
          (payload) => {
            const row = payload.new && payload.new.announcement_id ? payload.new : payload.old;
            const refresh = row && window.bdCommentRefreshers && window.bdCommentRefreshers.get(String(row.announcement_id));
            if (refresh) refresh();
          }
        )
        .subscribe((status) => {
          musicRealtimeConnected=status==="SUBSCRIBED";
          if(musicRealtimeConnected){
            if(musicFallbackTimer){clearInterval(musicFallbackTimer);musicFallbackTimer=null;}
          }else if(!musicFallbackTimer){
            musicFallbackTimer=setInterval(()=>{if(!document.hidden)loadMusicSettings();},60000);
          }
        });
    }

    setInterval(()=>{if(discordStatusSince){const mins=Math.floor((Date.now()-discordStatusSince)/60000);const labels={online:"Online",idle:"Idle",dnd:"Do Not Disturb"};document.getElementById("discordStatus").textContent=labels[discordStatusValue]+" · "+(mins<60?mins+"m":Math.floor(mins/60)+"h "+mins%60+"m");}},60000);

    // Community content tabs and public file library.
    (() => {
      const tabs=[
        {button:document.getElementById("announcementsTab"),panel:document.getElementById("announcementsTabPanel")},
        {button:document.getElementById("pollsTab"),panel:document.getElementById("pollsTabPanel")},
        {button:document.getElementById("stuffTab"),panel:document.getElementById("stuffTabPanel")}
      ];
      tabs.forEach(({button})=>button?.addEventListener("click",()=>{
        tabs.forEach(item=>{
          const active=item.button===button;
          item.button.classList.toggle("active",active);
          item.button.setAttribute("aria-selected",String(active));
          item.panel.hidden=!active;
        });
        if(button.id==="stuffTab")loadStuffFiles();
      }));
    })();

    let stuffCategory="All";
    let stuffLoaded=false;
    let stuffLoading=false;
    const STUFF_BUCKET="stuff-files";
    const STUFF_MAX_BYTES=500*1024*1024;
    const stuffFilesEl=document.getElementById("stuffFiles");
    const stuffUploadPanel=document.getElementById("stuffAdminUpload");
    function formatStuffSize(bytes){
      if(!Number.isFinite(Number(bytes)))return "Unknown size";
      const units=["B","KB","MB","GB"];let n=Number(bytes),u=0;
      while(n>=1024&&u<units.length-1){n/=1024;u++;}
      return (u===0?Math.round(n):n.toFixed(1))+" "+units[u];
    }
    function renderStuffFiles(rows){
      stuffFilesEl.replaceChildren();
      if(!rows.length){const empty=document.createElement("div");empty.className="empty";empty.textContent="No files in this category yet.";stuffFilesEl.append(empty);return;}
      rows.forEach(row=>{
        const card=document.createElement("article");card.className="stuff-file-card";
        const top=document.createElement("div");top.className="stuff-file-top";
        const title=document.createElement("h3");title.textContent=row.title;
        const badge=document.createElement("span");badge.className="stuff-category-badge";badge.textContent=row.category;
        top.append(title,badge);card.append(top);
        if(row.description){const desc=document.createElement("p");desc.className="stuff-file-description";desc.textContent=row.description;card.append(desc);}
        const meta=document.createElement("div");meta.className="stuff-file-meta";
        const name=document.createElement("span");name.className="stuff-file-name";name.textContent=row.file_name;
        const size=document.createElement("span");size.textContent=formatStuffSize(row.file_size);
        const date=document.createElement("span");date.textContent=new Date(row.created_at).toLocaleDateString();
        meta.append(name,size,date);card.append(meta);
        const actions=document.createElement("div");actions.className="stuff-file-actions";
        const link=document.createElement("a");link.className="action stuff-download";link.href=row.public_url;link.target="_blank";link.rel="noopener noreferrer";link.download=row.file_name;link.textContent="Download";actions.append(link);
        if(isSiteAdmin){const del=document.createElement("button");del.className="action danger";del.type="button";del.textContent="Delete";del.addEventListener("click",()=>deleteStuffFile(row,del));actions.append(del);}
        card.append(actions);stuffFilesEl.append(card);
      });
    }
        async function loadStuffFiles(force=false){
      if(stuffLoading||(!force&&stuffLoaded))return;
      stuffLoading=true;stuffFilesEl.innerHTML='<div class="empty">Loading files...</div>';
      try{
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),12000);
        try{
          const params=new URLSearchParams({select:"id,title,description,category,file_name,storage_path,public_url,file_size,created_at",order:"created_at.desc",limit:"250"});
          if(stuffCategory!=="All")params.set("category","eq."+stuffCategory);
          const response=await fetch(SUPABASE_URL+"/rest/v1/site_files?"+params.toString(),{
            headers:{apikey:SUPABASE_ANON_KEY,Accept:"application/json"},
            cache:"no-store",signal:controller.signal
          });
          if(!response.ok){
            const detail=await response.text().catch(()=>"");
            throw new Error("Stuff library request failed (HTTP "+response.status+"). "+detail.slice(0,240));
          }
          const data=await response.json();
          renderStuffFiles(data||[]);stuffLoaded=true;
        }finally{clearTimeout(timeout);}
      }catch(error){
        stuffFilesEl.textContent=error.name==="AbortError"?"Stuff library request timed out.":"Could not load files: "+(error.message||"check the Stuff library SQL setup.");
        console.warn("Could not load Stuff files:",error);
      }finally{stuffLoading=false;}
    }
    document.querySelectorAll(".stuff-filter").forEach(button=>button.addEventListener("click",()=>{
      stuffCategory=button.dataset.stuffCategory;
      document.querySelectorAll(".stuff-filter").forEach(item=>item.classList.toggle("active",item===button));
      loadStuffFiles(true);
    }));
    window.bdLoadStuffFiles=loadStuffFiles;
    async function deleteStuffFile(row,button){
      if(!isSiteAdmin||!confirm("Delete "+row.file_name+"? This cannot be undone."))return;
      button.disabled=true;
      try{
        const {error:storageError}=await supabase.storage.from(STUFF_BUCKET).remove([row.storage_path]);
        if(storageError)throw storageError;
        const {error}=await supabase.from("site_files").delete().eq("id",row.id);
        if(error)throw error;
        stuffLoaded=false;await loadStuffFiles(true);
      }catch(error){alert("Could not delete file: "+error.message);button.disabled=false;}
    }
    document.getElementById("stuffUploadForm").addEventListener("submit",async event=>{
      event.preventDefault();
      if(!isSiteAdmin){document.getElementById("stuffUploadStatus").textContent="Admin access required.";return;}
      const file=document.getElementById("stuffFile").files[0];
      const title=document.getElementById("stuffTitle").value.trim();
      const description=document.getElementById("stuffDescription").value.trim();
      const category=document.getElementById("stuffCategory").value;
      const status=document.getElementById("stuffUploadStatus");
      const button=document.getElementById("stuffUploadButton");
      if(!file||!title)return;
      if(file.size>STUFF_MAX_BYTES){status.textContent="That file is larger than 500 MB.";return;}
      button.disabled=true;status.textContent="Uploading...";
      const safeName=file.name.replace(/[\\/\\?%*:|"<>]/g,"_").slice(0,180)||"download";
      const path=crypto.randomUUID()+"/"+safeName;
      try{
        const {error:uploadError}=await supabase.storage.from(STUFF_BUCKET).upload(path,file,{upsert:false,contentType:file.type||"application/octet-stream"});
        if(uploadError)throw uploadError;
        const publicUrl=supabase.storage.from(STUFF_BUCKET).getPublicUrl(path).data.publicUrl;
        const {data:userData,error:userError}=await supabase.auth.getUser();
        if(userError||!userData?.user)throw userError||new Error("Admin session expired. Please log in again.");
        const {error:rowError}=await supabase.from("site_files").insert({title,description,category,file_name:file.name,storage_path:path,public_url:publicUrl,file_size:file.size,content_type:file.type||"application/octet-stream",uploaded_by:userData.user.id});
        if(rowError){await supabase.storage.from(STUFF_BUCKET).remove([path]);throw rowError;}
        event.target.reset();status.textContent="File uploaded.";
        stuffLoaded=false;await loadStuffFiles(true);
      }catch(error){status.textContent="Upload failed: "+error.message;console.error("Stuff upload failed:",error);}
      finally{button.disabled=false;}
    });

    async function loadPublicPolls(){
      const host=document.getElementById("publicPolls");if(!host)return;
      try{
        const pollController=new AbortController();
        const pollTimeout=setTimeout(()=>pollController.abort(),12000);
        let r;
        try{
          r=await fetch(SUPABASE_URL+"/rest/v1/site_polls?select=id,question,options,closes_at,created_at,is_active,hide_results_until_closed&order=is_active.desc,created_at.desc&limit=30",{
            headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store",signal:pollController.signal
          });
        }finally{clearTimeout(pollTimeout);}
        if(!r.ok){
          const detail=await r.text().catch(()=>"");
          console.error("Poll list request failed:",r.status,detail);
          if(r.status===401||r.status===403)throw new Error("Polls are blocked by database permissions. Run the poll-read-fix.sql repair in Supabase.");
          if(r.status===404)throw new Error("The polls table was not found. Run the community-features.sql migration in Supabase.");
          throw new Error("Polls could not load (HTTP "+r.status+"). Check the Supabase SQL setup.");
        }
        const polls=await r.json();host.replaceChildren();
        if(!polls.length){host.textContent="No polls yet.";return;}
        for(const poll of polls){
          const card=document.createElement("article");card.className="poll-card";card.dataset.pollId=String(poll.id);
          const title=document.createElement("h3");title.textContent=poll.question;card.append(title);
          const status=document.createElement("div");status.className="poll-countdown";status.setAttribute("role","status");
          const closeAt=poll.closes_at?new Date(poll.closes_at).getTime():null;
          const hiddenResults=poll.hide_results_until_closed===true;
          const choices=document.createElement("div");choices.setAttribute("role","group");choices.setAttribute("aria-label","Poll options");
          const votedKey="bd_poll_voted_"+poll.id,already=localStorage.getItem(votedKey)==="1";
          const inputs=[];
          (poll.options||[]).forEach((option,index)=>{
            const label=document.createElement("label");label.className="poll-option";
            const input=document.createElement("input");input.type="radio";input.name="poll_"+poll.id;input.value=String(index);
            input.disabled=already||poll.is_active===false||(closeAt!==null&&Number.isFinite(closeAt)&&closeAt<=Date.now());
            const span=document.createElement("span");span.textContent=String(option);
            label.append(input,span);choices.append(label);inputs.push(input);
          });
          const actions=document.createElement("div");actions.className="admin-button-row";
          const vote=document.createElement("button");vote.type="button";vote.className="action";
          vote.textContent=(poll.is_active===false||(closeAt!==null&&Number.isFinite(closeAt)&&closeAt<=Date.now()))?"Voting closed":already?"Vote recorded":"Vote";
          vote.disabled=already||poll.is_active===false||(closeAt!==null&&Number.isFinite(closeAt)&&closeAt<=Date.now());
          const results=document.createElement("div");results.className="poll-results";
          let resultsLoaded=false;
          const showResults=async()=>{
            const res=await fetch(SUPABASE_URL+"/rest/v1/rpc/get_site_poll_results",{
              method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
              body:JSON.stringify({p_poll_id:poll.id}),cache:"no-store"
            });
            if(!res.ok){results.textContent="Results are unavailable right now.";return;}
            const data=await res.json();
            if(data&&data.hidden===true){results.textContent="Results will be available when voting closes.";return;}
            resultsLoaded=true;results.replaceChildren();
            const counts=data.counts||[],total=Number(data.total||0);
            (poll.options||[]).forEach((option,index)=>{
              const count=Number(counts[index]||0),pct=total?Math.round(count/total*100):0;
              const row=document.createElement("div");row.className="poll-result-row";
              const name=document.createElement("span");name.textContent=String(option);
              const value=document.createElement("strong");value.textContent=count+" · "+pct+"%";
              const track=document.createElement("div");track.className="poll-result-track";
              const fill=document.createElement("span");fill.style.width=pct+"%";track.append(fill);
              row.append(name,value,track);results.append(row);
            });
            const meta=document.createElement("div");meta.className="poll-meta";meta.textContent=total+" vote"+(total===1?"":"s");results.append(meta);
          };
          const isClosed=()=>poll.is_active===false||(closeAt!==null&&Number.isFinite(closeAt)&&closeAt<=Date.now());
          const updateCountdown=()=>{
            const remaining=closeAt===null?null:closeAt-Date.now();
            if(isClosed()){
              status.textContent="Voting closed";status.classList.add("closed");
              vote.disabled=true;vote.textContent="Voting closed";inputs.forEach(input=>input.disabled=true);
              if(hiddenResults&&!resultsLoaded&&!card.dataset.resultsLoading){card.dataset.resultsLoading="1";showResults();}
            }else{
              status.classList.remove("closed");
              if(remaining===null||!Number.isFinite(remaining))status.textContent="Open";
              else{
                const seconds=Math.max(0,Math.floor(remaining/1000));
                const days=Math.floor(seconds/86400),hours=Math.floor((seconds%86400)/3600),minutes=Math.floor((seconds%3600)/60),secs=seconds%60;
                status.textContent="Closes in "+(days?days+"d "+hours+"h":hours?hours+"h "+minutes+"m":minutes?minutes+"m":secs+"s");
              }
            }
          };
          card.updatePollCountdown=updateCountdown;updateCountdown();
          vote.addEventListener("click",async()=>{
            const selected=choices.querySelector('input[type="radio"]:checked');if(!selected)return;
            vote.disabled=true;vote.textContent="Submitting...";
            try{
              const response=await fetch(SUPABASE_URL+"/rest/v1/rpc/cast_site_poll_vote",{
                method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
                body:JSON.stringify({p_poll_id:poll.id,p_visitor_id:visitorId,p_option_index:Number(selected.value)})
              });
              if(!response.ok){const err=await response.json().catch(()=>({message:"Vote failed"}));throw new Error(err.message||"Vote failed");}
              localStorage.setItem(votedKey,"1");inputs.forEach(input=>input.disabled=true);vote.textContent="Vote recorded";
              if(hiddenResults&&!isClosed())results.textContent="Results will be available when voting closes.";
              else await showResults();
            }catch(error){vote.disabled=false;vote.textContent="Vote";alert(error.message);}
          });
          actions.append(vote);card.append(status,choices,actions,results);host.append(card);
          if(hiddenResults&&!isClosed())results.textContent="Results will be available when voting closes.";
          else await showResults();
        }
        if(window.bdPollCountdownTimer)clearInterval(window.bdPollCountdownTimer);
        window.bdPollCountdownTimer=setInterval(()=>{
          if(document.hidden)return;
          document.querySelectorAll("#publicPolls .poll-card").forEach(card=>{if(typeof card.updatePollCountdown==="function")card.updatePollCountdown();});
        },1000);
      }catch(error){host.textContent=error.name==="AbortError"?"Poll request timed out.":(error.message||"Could not load polls.");console.warn("Could not load polls:",error);}
    }
    window.bdLoadPublicPolls=loadPublicPolls;
    loadPublicPolls();
    async function loadAdminSuggestions(){
      const host=document.getElementById("suggestionAdminList");
      if(!host||!supabase||!isSiteAdmin)return;
      host.textContent="Loading suggestions...";
      try{
        const result=await Promise.race([
          supabase.from("community_suggestions").select("id,display_name,suggestion,status,created_at").order("created_at",{ascending:false}).limit(100),
          new Promise((_,reject)=>setTimeout(()=>reject(new Error("Request timed out. Check your connection and Supabase.")),12000))
        ]);
        host.replaceChildren();
        if(result.error)throw result.error;
        if(!result.data?.length){host.textContent="No suggestions yet.";return;}
        result.data.forEach(item=>{
          const row=document.createElement("div");row.className="suggestion-admin-row";
          const main=document.createElement("div");main.className="suggestion-admin-main";
          const heading=document.createElement("strong");heading.textContent=item.display_name||"Guest";
          const date=document.createElement("small");date.textContent=item.created_at?new Date(item.created_at).toLocaleString():"";
          const body=document.createElement("p");body.textContent=item.suggestion||"";
          main.append(heading,date,body);
          const controls=document.createElement("div");controls.className="suggestion-admin-controls";
          const state=document.createElement("select");
          [["new","New"],["reviewed","Reviewed"],["accepted","Accepted"],["declined","Declined"]].forEach(([value,label])=>state.add(new Option(label,value)));
          state.value=item.status||"new";
          state.addEventListener("change",async()=>{
            state.disabled=true;
            const {error}=await supabase.from("community_suggestions").update({status:state.value}).eq("id",item.id);
            if(error){alert("Could not update suggestion: "+error.message);state.value=item.status||"new";}
            else item.status=state.value;
            state.disabled=false;
          });
          const remove=document.createElement("button");remove.type="button";remove.className="action danger";remove.textContent="Delete";
          remove.addEventListener("click",async()=>{
            if(!confirm("Delete this suggestion?"))return;
            remove.disabled=true;
            const {error}=await supabase.from("community_suggestions").delete().eq("id",item.id);
            if(error){alert("Could not delete suggestion: "+error.message);remove.disabled=false;}
            else row.remove();
          });
          controls.append(state,remove);row.append(main,controls);host.append(row);
        });
      }catch(error){host.textContent="Could not load suggestions: "+(error.message||"Unknown error");}
    }

    document.getElementById("suggestionForm")?.addEventListener("submit",async event=>{
      event.preventDefault();
      const status=document.getElementById("suggestionStatus"),button=document.getElementById("sendSuggestionBtn");
      if(visitorBanState.banned){status.textContent="Your visitor ID is banned from interacting with this website.";return;}
      const textValue=document.getElementById("suggestionText").value.trim();
      const name=document.getElementById("suggestionName").value.trim().slice(0,32)||"Guest";
      if(textValue.length<5||textValue.length>1000){status.textContent="Suggestions must be 5–1000 characters.";return;}
      button.disabled=true;status.textContent="Sending...";
      try{
        const {error}=await supabase.from("community_suggestions").insert({visitor_id:visitorId,display_name:name,suggestion:textValue,status:"new"});
        if(error)throw error;
        event.target.reset();status.textContent="Suggestion sent. Thank you!";
      }catch(error){status.textContent="Could not send suggestion: "+(error.message||"Unknown error");}
      finally{button.disabled=false;}
    });

    async function loadAdminPolls(){
      if(!supabase||!isSiteAdmin)return;
      const host=document.getElementById("pollAdminList");
      const {data,error}=await supabase.from("site_polls").select("id,question,options,is_active,closes_at,hide_results_until_closed")
        .order("is_active",{ascending:false}).order("created_at",{ascending:false}).limit(30);
      host.replaceChildren();
      if(error){host.textContent="Run community-upgrades.sql to enable the new poll controls.";return;}
      if(!data?.length){host.textContent="No polls created yet.";return;}
      data.forEach(p=>{
        const row=document.createElement("div");row.className="poll-admin-row";
        const info=document.createElement("div");info.className="poll-admin-info";
        const label=document.createElement("strong");label.textContent=p.question;
        const meta=document.createElement("small");meta.textContent=(p.is_active?"Open":"Closed")+" · "+(p.hide_results_until_closed?"Results hidden until close":"Results visible");
        info.append(label,meta);
        const actions=document.createElement("div");actions.className="poll-admin-actions";
        const closeBtn=document.createElement("button");closeBtn.type="button";closeBtn.className="action secondary";closeBtn.textContent=p.is_active?"Close":"Reopen";
        closeBtn.addEventListener("click",async()=>{
          closeBtn.disabled=true;const expired=p.closes_at&&new Date(p.closes_at).getTime()<=Date.now();
          const update={is_active:!p.is_active};if(!p.is_active&&expired)update.closes_at=null;
          const {error}=await supabase.from("site_polls").update(update).eq("id",p.id);
          if(error)alert("Could not update poll: "+error.message);
          await loadAdminPolls();await loadPublicPolls();
        });
        const visibilityBtn=document.createElement("button");visibilityBtn.type="button";visibilityBtn.className="action secondary";visibilityBtn.textContent=p.hide_results_until_closed?"Show results":"Hide results";
        visibilityBtn.addEventListener("click",async()=>{
          visibilityBtn.disabled=true;
          const {error}=await supabase.from("site_polls").update({hide_results_until_closed:!p.hide_results_until_closed}).eq("id",p.id);
          if(error)alert("Could not update results setting: "+error.message);
          await loadAdminPolls();await loadPublicPolls();
        });
        const duplicateBtn=document.createElement("button");duplicateBtn.type="button";duplicateBtn.className="action secondary";duplicateBtn.textContent="Duplicate";
        duplicateBtn.addEventListener("click",async()=>{
          duplicateBtn.disabled=true;
          const {error}=await supabase.from("site_polls").insert({question:p.question,options:p.options,closes_at:null,is_active:true,hide_results_until_closed:p.hide_results_until_closed});
          if(error)alert("Could not duplicate poll: "+error.message);
          await loadAdminPolls();await loadPublicPolls();
        });
        const deleteBtn=document.createElement("button");deleteBtn.type="button";deleteBtn.className="action danger";deleteBtn.textContent="Delete";
        deleteBtn.addEventListener("click",async()=>{
          if(!confirm("Delete this poll and all its votes?"))return;
          deleteBtn.disabled=true;
          const {error}=await supabase.from("site_polls").delete().eq("id",p.id);
          if(error)alert("Could not delete poll: "+error.message);
          await loadAdminPolls();await loadPublicPolls();
        });
        actions.append(closeBtn,visibilityBtn,duplicateBtn,deleteBtn);row.append(info,actions);host.append(row);
      });
    }
    document.getElementById("pollCreateForm").addEventListener("submit",async e=>{
      e.preventDefault();
      if(!supabase||!isSiteAdmin)return;
      const status=document.getElementById("pollAdminStatus");
      const question=document.getElementById("pollQuestion").value.trim();
      const options=document.getElementById("pollOptions").value.split("\n").map(x=>x.trim()).filter(Boolean);
      if(!question||question.length>240){status.textContent="Enter a poll question (1–240 characters).";return;}
      if(options.length<2||options.length>8){status.textContent="Add between 2 and 8 options.";return;}
      const closes=document.getElementById("pollClosesAt").value;
      const {error}=await supabase.from("site_polls").insert({question,options,closes_at:closes?new Date(closes).toISOString():null,hide_results_until_closed:document.getElementById("pollHideResults").checked});
      status.textContent=error?"Could not create poll: "+error.message:"Poll created.";
      if(!error){
         const {error:pushError}=await supabase.functions.invoke("send-announcement-push",{body:{type:"poll",title:"New poll: "+question,body:"A new community poll is available. Cast your vote on Bingus Dingus."}});
         if(pushError)console.warn("Poll was created, but poll notifications could not be sent:",pushError);
         e.target.reset();await loadAdminPolls();await loadPublicPolls();
       }
    });


    let announcementSearchTimer=null;
    document.getElementById("announcementSearch").addEventListener("input",e=>{
      searchQuery=e.target.value.trim().toLowerCase();
      clearTimeout(announcementSearchTimer);
      announcementSearchTimer=setTimeout(()=>loadAnnouncements(),250);
    });
    document.getElementById("categoryFilter").addEventListener("change",e=>{selectedCategory=e.target.value;loadAnnouncements();});
    document.getElementById("previewBtn").addEventListener("click",()=>{
      document.getElementById("previewTitle").textContent=document.getElementById("title").value.trim()||"Untitled announcement";
      document.getElementById("previewBody").textContent=document.getElementById("body").value.trim()||"No message yet.";
      document.getElementById("previewCategory").textContent=document.getElementById("announcementCategory").value||"General";
      const previewMedia=document.getElementById("previewMedia");
      previewMedia.innerHTML="";
      Array.from(document.getElementById("image").files).forEach(file=>{
        const url=URL.createObjectURL(file);
        const type=file.type||"";
        const el=document.createElement(type.startsWith("video/")?"video":type.startsWith("audio/")?"audio":"img");
        el.src=url;
        if(el.tagName==="VIDEO"||el.tagName==="AUDIO"){el.controls=true;el.preload="metadata";if(el.tagName==="VIDEO")el.playsInline=true;}
        else{el.alt=file.name;el.loading="lazy";}
        previewMedia.append(el);
      });
      const preview=document.getElementById("announcementPreview");
      if(typeof preview.showModal==="function")preview.showModal();else preview.setAttribute("open","");
    });
    document.getElementById("closePreview").addEventListener("click",()=>document.getElementById("announcementPreview").close());
    loadAnnouncements();
    loadMusicSettings();

    // Supabase Realtime handles normal track changes. A slower fallback is
    // enabled only while the Realtime channel is disconnected.

    const startLiveServices=()=>{
      initializeAdminSdk()
        .then(() => startAnnouncementUpdates())
        .catch((error) => {
          console.error("Live announcement updates could not start:", error);
        });
    };
    if("requestIdleCallback" in window)requestIdleCallback(startLiveServices,{timeout:2500});
    else setTimeout(startLiveServices,500);
  
    // enabled only while the Realtime channel is disconnected.

    const startLiveServices=()=>{
      initializeAdminSdk()
        .then(() => startAnnouncementUpdates())
        .catch((error) => {
          console.error("Live announcement updates could not start:", error);
        });
    };
    if("requestIdleCallback" in window)requestIdleCallback(startLiveServices,{timeout:2500});
    else setTimeout(startLiveServices,500);
  