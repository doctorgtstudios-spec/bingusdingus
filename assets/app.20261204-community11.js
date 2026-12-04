
    const SUPABASE_URL = "https://rpihduffjazxxgzaalvd.supabase.co";
    const SUPABASE_ANON_KEY = "sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQXW";

    const DISCORD_USER_ID = "1373579197208985742";

    // Register the service worker for every visitor so offline navigation works
    // even if they never enable push notifications.
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("/sw.js", {scope:"/"})
          .catch(error => console.warn("Service worker registration failed:", error));
      }, {once:true});
    }

    // Lightweight decorative snowfall; respects reduced-motion preferences.
    (() => {
      const canvas = document.getElementById("snowCanvas");
      const ctx = canvas && canvas.getContext("2d");
      if (!ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      let width = 0, height = 0, flakes = [];
      const reducedLoad = window.matchMedia("(pointer: coarse)").matches ||
        (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
        (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
      const amount = reducedLoad ? 28 : Math.min(110, Math.max(35, Math.floor(window.innerWidth / 12)));
      const snowFrameInterval = reducedLoad ? 1000 / 30 : 1000 / 60;
      function resizeSnow() {
        const dpr = Math.min(window.devicePixelRatio || 1, reducedLoad ? 1 : 1.5);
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
        if (timestamp - lastSnowFrame < snowFrameInterval) {
          snowFrame = requestAnimationFrame(drawSnow);
          return;
        }
        const deltaScale = lastSnowFrame ? Math.min((timestamp - lastSnowFrame) / (1000 / 60), 2) : 1;
        lastSnowFrame = timestamp;
        ctx.clearRect(0, 0, width, height);
        for (const flake of flakes) {
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255," + flake.opacity + ")";
          ctx.fill();
          flake.y += flake.speed * deltaScale;
          flake.x += (flake.drift + Math.sin(flake.y * 0.012) * 0.18) * deltaScale;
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

    // Public browser keys for GIF providers; these are not server secrets.
    const GIF_SETTING_KEYS = { giphy: "gif_giphy_api_key", klipy: "gif_klipy_app_key", tenor: "gif_tenor_api_key" };
    const GIF_KLIPY_APPROVAL_KEY = "gif_klipy_approved";
    const GIF_PROVIDER_KEYS = { giphy: "", klipy: "", tenor: "", klipyApproved: false };
    let gifProvider = "giphy", gifPickerView = "trending", gifTargetTextarea = null, gifSearchTimer = null, gifSearchController = null;
    const gifDialog = document.createElement("dialog");
    gifDialog.className = "gif-picker-dialog";
    gifDialog.setAttribute("aria-label", "GIF picker");
    gifDialog.innerHTML = '<div class="gif-picker-shell"><div class="gif-picker-head"><strong>Choose a GIF</strong><button type="button" class="reaction-btn" id="bdGifClose">Close</button></div><div class="gif-provider-tabs" role="tablist" aria-label="GIF providers"><button type="button" class="active" data-gif-provider="giphy">GIPHY</button><button type="button" data-gif-provider="klipy">KLIPY</button><button type="button" data-gif-provider="tenor">Tenor (legacy)</button></div><div class="gif-view-tabs" role="tablist" aria-label="GIF library"><button type="button" class="active" data-gif-view="trending">Trending</button><button type="button" data-gif-view="favorites">Favorites</button><button type="button" data-gif-view="recent">Recent</button></div><input id="bdGifSearch" type="search" maxlength="100" placeholder="Search GIFs..." aria-label="Search GIFs"><div id="bdGifStatus" class="gif-picker-status" role="status">Loading trending GIFs...</div><div id="bdGifResults" class="gif-picker-results"></div><div class="gif-picker-credit">GIFs are provided by the selected provider.</div></div>';
    document.body.append(gifDialog);
    document.getElementById("bdGifClose").addEventListener("click", () => gifDialog.close());
    gifDialog.addEventListener("click", event => { if (event.target === gifDialog) gifDialog.close(); });

    async function loadPublicGifProviderKeys() {
      try {
        const query = [...Object.values(GIF_SETTING_KEYS), GIF_KLIPY_APPROVAL_KEY].map(encodeURIComponent).join(",");
        const response = await fetch(SUPABASE_URL + "/rest/v1/site_settings?setting_key=in.(" + query + ")&select=setting_key,setting_value", { headers: { apikey: SUPABASE_ANON_KEY }, cache: "no-store" });
        if (!response.ok) return;
        const rows = await response.json();
        rows.forEach(row => {
          const provider = Object.keys(GIF_SETTING_KEYS).find(key => GIF_SETTING_KEYS[key] === row.setting_key);
          if (provider) GIF_PROVIDER_KEYS[provider] = String(row.setting_value || "").trim();
          if (row.setting_key === GIF_KLIPY_APPROVAL_KEY) GIF_PROVIDER_KEYS.klipyApproved = row.setting_value === "true";
        });
      } catch (error) { console.warn("Could not load GIF provider settings:", error); }
    }
    loadPublicGifProviderKeys();

    function normalizeGifResult(provider, item) {
      if (provider === "giphy") {
        const images = item.images || {};
        return { title: item.title || "GIF", preview: images.fixed_width_small?.url || images.preview_gif?.url || images.fixed_width?.url || images.original?.url, url: images.original?.url || images.fixed_width?.url };
      }
      if (provider === "tenor") {
        const formats = item.media_formats || {};
        return { title: item.content_description || item.title || "GIF", preview: formats.tinygif?.url || formats.nanogif?.url || formats.gif?.url, url: formats.gif?.url || formats.mediumgif?.url || formats.tinygif?.url };
      }
      const file = item.file || {}, small = file.sm || file.md || file.hd || {}, large = file.hd || file.md || file.sm || {};
      return { title: item.title || "GIF", preview: small.webp?.url || small.gif?.url || large.webp?.url || large.gif?.url, url: large.gif?.url || large.webp?.url || small.gif?.url || small.webp?.url };
    }

    const GIF_FAVORITES_KEY = "bd_gif_favorites_v1";
    const GIF_RECENT_KEY = "bd_gif_recent_v1";
    function readGifStore(key) {
      try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
      catch { return []; }
    }
    function setGifView(view) {
      gifPickerView = view;
      document.querySelectorAll("[data-gif-view]").forEach(button => button.classList.toggle("active", button.dataset.gifView === view));
    }
    function renderGifPickerResults(items, provider, normalized = false) {
      const host = document.getElementById("bdGifResults"); host.replaceChildren();
      const usable = (items || []).map(item => normalized ? item : { ...normalizeGifResult(provider, item), provider })
        .filter(item => item.preview && item.url && item.provider);
      if (!usable.length) {
        document.getElementById("bdGifStatus").textContent = gifPickerView === "favorites" ? "No favorite GIFs saved yet." : gifPickerView === "recent" ? "No recently used GIFs yet." : "No GIFs found. Try another search.";
        return;
      }
      document.getElementById("bdGifStatus").textContent = usable.length + " GIFs";
      usable.forEach(gif => {
        const card = document.createElement("div"); card.className = "gif-picker-result";
        const button = document.createElement("button"); button.type = "button"; button.className = "gif-picker-item"; button.setAttribute("aria-label", "Add GIF: " + gif.title);
        const image = document.createElement("img"); image.src = gif.preview; image.alt = gif.title; image.loading = "lazy"; image.decoding = "async"; button.append(image);
        button.addEventListener("click", () => {
          if (!gifTargetTextarea) return;
          const marker = "[[gif:" + encodeURIComponent(gif.url) + "]]";
          const start = gifTargetTextarea.selectionStart ?? gifTargetTextarea.value.length, end = gifTargetTextarea.selectionEnd ?? start;
          const prefix = start > 0 && !/\s$/.test(gifTargetTextarea.value.slice(0, start)) ? " " : "";
          const suffix = end < gifTargetTextarea.value.length && !/^\s/.test(gifTargetTextarea.value.slice(end)) ? " " : "";
          gifTargetTextarea.setRangeText(prefix + marker + suffix, start, end, "end");
          const recent = readGifStore(GIF_RECENT_KEY).filter(item => item.url !== gif.url);
          recent.unshift({ provider: gif.provider, title: gif.title, preview: gif.preview, url: gif.url, used_at: Date.now() });
          localStorage.setItem(GIF_RECENT_KEY, JSON.stringify(recent.slice(0, 30)));
          gifTargetTextarea.dispatchEvent(new Event("input", { bubbles: true }));
          gifTargetTextarea.focus(); gifDialog.close();
        });
        const favorites = readGifStore(GIF_FAVORITES_KEY);
        const isFavorite = favorites.some(item => item.url === gif.url);
        const favorite = document.createElement("button"); favorite.type = "button"; favorite.className = "gif-picker-favorite" + (isFavorite ? " active" : "");
        favorite.textContent = isFavorite ? "★" : "☆"; favorite.setAttribute("aria-label", isFavorite ? "Remove from favorites" : "Add to favorites");
        favorite.addEventListener("click", event => {
          event.stopPropagation();
          const saved = readGifStore(GIF_FAVORITES_KEY), exists = saved.some(item => item.url === gif.url);
          const next = exists ? saved.filter(item => item.url !== gif.url) : [{ provider: gif.provider, title: gif.title, preview: gif.preview, url: gif.url }, ...saved].slice(0, 100);
          localStorage.setItem(GIF_FAVORITES_KEY, JSON.stringify(next));
          if (gifPickerView === "favorites") renderGifPickerResults(readGifStore(GIF_FAVORITES_KEY).filter(item => item.provider === gifProvider), null, true);
          else { favorite.classList.toggle("active", !exists); favorite.textContent = exists ? "☆" : "★"; favorite.setAttribute("aria-label", exists ? "Add to favorites" : "Remove from favorites"); }
        });
        card.append(button, favorite); host.append(card);
      });
    }

    async function searchGifProvider(query) {
      const status = document.getElementById("bdGifStatus"), host = document.getElementById("bdGifResults");
      const searchInput = document.getElementById("bdGifSearch");
      searchInput.placeholder = gifProvider === "klipy" ? "Search KLIPY" : "Search GIFs...";
      document.querySelector(".gif-picker-credit").textContent =
        gifProvider === "giphy" ? "Powered By GIPHY" : gifProvider === "klipy" ? "Powered by KLIPY" : "Powered by Tenor";
      if (gifSearchController) gifSearchController.abort();
      gifSearchController = new AbortController();
      const signal = gifSearchController.signal, key = GIF_PROVIDER_KEYS[gifProvider];
      host.replaceChildren();

      if (gifPickerView === "favorites") { renderGifPickerResults(readGifStore(GIF_FAVORITES_KEY).filter(item => item.provider === gifProvider), null, true); return; }
      if (gifPickerView === "recent") { renderGifPickerResults(readGifStore(GIF_RECENT_KEY).filter(item => item.provider === gifProvider), null, true); return; }
      if (gifProvider === "klipy" && !GIF_PROVIDER_KEYS.klipyApproved) {
        status.textContent = "KLIPY requires prior approval before integration alongside other GIF providers. Contact developers@klipy.com.";
        return;
      }
      if (!key) {
        status.textContent = gifProvider === "tenor" ? "Tenor no longer accepts new API clients. Add an existing legacy key in Admin → GIF settings." : "Add this provider's API key in Admin → GIF settings.";
        return;
      }
      if (gifPickerView === "search" && !query.trim()) { setGifView("trending"); }
      const searching = gifPickerView === "search" && !!query.trim();
      status.textContent = searching ? "Searching..." : "Loading trending GIFs...";
      try {
        let url;
        if (gifProvider === "giphy") {
          const params = searching
            ? { api_key: key, q: query.trim(), limit: "24", rating: "pg" }
            : { api_key: key, limit: "24", rating: "pg" };
          url = "https://api.giphy.com/v1/gifs/" + (searching ? "search" : "trending") + "?" + new URLSearchParams(params);
        } else if (gifProvider === "tenor") {
          const params = { key, client_key: "bingusdingus", limit: "24", media_filter: "tinygif,gif", contentfilter: "high" };
          if (searching) params.q = query.trim();
          url = "https://tenor.googleapis.com/v2/" + (searching ? "search" : "featured") + "?" + new URLSearchParams(params);
        } else {
          const params = { page: "1", per_page: "24", customer_id: visitorId, locale: "ro", content_filter: "high", format_filter: "gif,webp" };
          if (searching) params.q = query.trim();
          url = "https://api.klipy.com/api/v1/" + encodeURIComponent(key) + "/gifs/" + (searching ? "search" : "trending") + "?" + new URLSearchParams(params);
        }
        const response = await fetch(url, { signal, cache: "no-store" });
        if (!response.ok) throw new Error("Provider returned HTTP " + response.status);
        const data = await response.json();
        if (signal.aborted) return;
        const items = gifProvider === "giphy" ? (data.data || []) : gifProvider === "tenor" ? (data.results || []) : (data.data?.data || data.data || []);
        renderGifPickerResults(items, gifProvider);
      } catch (error) {
        if (error.name !== "AbortError") { status.textContent = "GIF loading failed. Check the API key and provider access."; console.warn("GIF loading failed:", error); }
      }
    }

    function openGifPicker(textarea) {
      gifTargetTextarea = textarea; document.getElementById("bdGifSearch").value = ""; gifProvider = "giphy"; setGifView("trending");
      document.querySelectorAll("[data-gif-provider]").forEach(button => button.classList.toggle("active", button.dataset.gifProvider === gifProvider));
      gifDialog.showModal(); searchGifProvider(""); document.getElementById("bdGifSearch").focus();
    }
    document.querySelectorAll("[data-gif-provider]").forEach(button => button.addEventListener("click", () => {
      gifProvider = button.dataset.gifProvider;
      document.querySelectorAll("[data-gif-provider]").forEach(tab => tab.classList.toggle("active", tab === button));
      searchGifProvider(document.getElementById("bdGifSearch").value);
    }));
    document.querySelectorAll("[data-gif-view]").forEach(button => button.addEventListener("click", () => {
      setGifView(button.dataset.gifView);
      document.getElementById("bdGifSearch").value = "";
      searchGifProvider("");
    }));
    document.getElementById("bdGifSearch").addEventListener("input", () => {
      clearTimeout(gifSearchTimer);
      const query = document.getElementById("bdGifSearch").value;
      setGifView(query.trim() ? "search" : "trending");
      gifSearchTimer = setTimeout(() => searchGifProvider(query), 300);
    });
    gifDialog.addEventListener("close", () => { if (gifSearchController) gifSearchController.abort(); gifTargetTextarea = null; });

    function renderCommentContent(container, value) {
      const source = String(value || ""), marker = /\[\[gif:([^\]]+)\]\]/g;
      let cursor = 0, match;
      while ((match = marker.exec(source))) {
        if (match.index > cursor) container.append(document.createTextNode(source.slice(cursor, match.index)));
        try {
          const url = decodeURIComponent(match[1]), parsed = new URL(url), host = parsed.hostname.toLowerCase();
          const allowed = parsed.protocol === "https:" && (host === "giphy.com" || host.endsWith(".giphy.com") || host === "tenor.com" || host.endsWith(".tenor.com") || host === "klipy.com" || host.endsWith(".klipy.com"));
          if (allowed) {
            const image = document.createElement("img"); image.className = "comment-gif"; image.src = parsed.href; image.alt = "GIF"; image.loading = "lazy"; image.decoding = "async"; image.referrerPolicy = "no-referrer"; container.append(image);
          } else container.append(document.createTextNode("[GIF unavailable]"));
        } catch { container.append(document.createTextNode("[GIF unavailable]")); }
        cursor = marker.lastIndex;
      }
      if (cursor < source.length) container.append(document.createTextNode(source.slice(cursor)));
    }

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
    const DEFAULT_SPOTIFY_TRACK = "https://open.spotify.com/track/4xJ0lzdFBB8LV7VZUYTqoZ";
    let currentSpotifyTrack = null;

    function normalizeSpotifyTrackUrl(value) {
      try {
        const url = new URL(value.trim());
        if (url.hostname !== "open.spotify.com" || !/^\/track\/[A-Za-z0-9]+\/?$/.test(url.pathname)) return null;
        return "https://open.spotify.com" + url.pathname.replace(/\/$/, "");
      } catch { return null; }
    }

    async function renderSpotifyTrack(trackUrl) {
      const normalized = normalizeSpotifyTrackUrl(trackUrl);
      const card = document.getElementById("musicCard");
      const frame = document.getElementById("spotifyPlayer");
      if (!normalized) {
        currentSpotifyTrack = null;
        card.classList.add("hidden");
        frame.classList.add("hidden");
        frame.removeAttribute("src");
        return;
      }
      if (normalized === currentSpotifyTrack) return;
      currentSpotifyTrack = normalized;
      frame.src = normalized.replace("open.spotify.com/track/", "open.spotify.com/embed/track/") + "?utm_source=generator&theme=0&autoplay=1";
      frame.classList.remove("hidden");
      card.classList.remove("hidden");
      document.getElementById("musicTitle").textContent = "Loading track...";
      document.getElementById("musicArtist").textContent = "Spotify";
      document.getElementById("musicOpen").href = normalized;
      try {
        const response = await fetch("https://open.spotify.com/oembed?url=" + encodeURIComponent(normalized));
        if (!response.ok) throw new Error("Track details unavailable");
        const data = await response.json();
        document.getElementById("musicTitle").textContent = data.title || "Spotify track";
        document.getElementById("musicArtist").textContent = data.author_name || "Spotify";
        const cover = document.getElementById("musicCover");
        if (data.thumbnail_url) cover.src = data.thumbnail_url;
      } catch (error) {
        document.getElementById("musicTitle").textContent = "Listen on Spotify";
        document.getElementById("musicArtist").textContent = "Track details could not be loaded";
      }
    }

    async function loadMusicSettings() {
      try {
        const response = await fetch(SUPABASE_URL + "/rest/v1/site_settings?setting_key=eq.spotify_track_url&select=setting_value&limit=1", {
          headers: { apikey: SUPABASE_ANON_KEY, Accept: "application/json" }, cache: "no-store"
        });
        if (!response.ok) throw new Error("Music settings table is not ready");
        const rows = await response.json();
        renderSpotifyTrack(rows[0] && rows[0].setting_value || DEFAULT_SPOTIFY_TRACK);
      } catch (error) {
        console.warn("Could not load saved music settings:", error);
        renderSpotifyTrack(DEFAULT_SPOTIFY_TRACK);
      }
    }

    async function loadMusicSettingsIntoAdmin() {
      if (!supabase) return;
      try {
        const { data, error } = await supabase.from("site_settings").select("setting_value").eq("setting_key", "spotify_track_url").maybeSingle();
        if (error) throw error;
        document.getElementById("spotifyTrackUrl").value = data && data.setting_value || DEFAULT_SPOTIFY_TRACK;
      } catch (error) { console.warn("Could not load music settings:", error); }
    }

    async function loadGifSettingsIntoAdmin() {
      if (!supabase) return;
      try {
        const { data, error } = await supabase.from("site_settings").select("setting_key,setting_value").in("setting_key", [...Object.values(GIF_SETTING_KEYS), GIF_KLIPY_APPROVAL_KEY]);
        if (error) throw error;
        const values = Object.fromEntries((data || []).map(row => [row.setting_key, row.setting_value || ""]));
        document.getElementById("gifGiphyKey").value = values[GIF_SETTING_KEYS.giphy] || "";
        document.getElementById("gifKlipyKey").value = values[GIF_SETTING_KEYS.klipy] || "";
        document.getElementById("gifTenorKey").value = values[GIF_SETTING_KEYS.tenor] || "";
        document.getElementById("gifKlipyApproved").checked = values[GIF_KLIPY_APPROVAL_KEY] === "true";
      } catch (error) { console.warn("Could not load GIF settings:", error); }
    }

    document.getElementById("saveGifKeysBtn").addEventListener("click", async () => {
      if (!supabase || !isSiteAdmin) return;
      const button = document.getElementById("saveGifKeysBtn"), status = document.getElementById("gifKeysStatus");
      button.disabled = true; status.textContent = "Saving...";
      const values = [
        { setting_key: GIF_SETTING_KEYS.giphy, setting_value: document.getElementById("gifGiphyKey").value.trim() },
        { setting_key: GIF_SETTING_KEYS.klipy, setting_value: document.getElementById("gifKlipyKey").value.trim() },
        { setting_key: GIF_SETTING_KEYS.tenor, setting_value: document.getElementById("gifTenorKey").value.trim() },
        { setting_key: GIF_KLIPY_APPROVAL_KEY, setting_value: document.getElementById("gifKlipyApproved").checked ? "true" : "false" }
      ];
      try {
        const { error } = await supabase.from("site_settings").upsert(values, { onConflict: "setting_key" });
        if (error) throw error;
        await loadPublicGifProviderKeys(); status.textContent = "GIF provider settings saved.";
      } catch (error) { status.textContent = "Could not save GIF settings: " + error.message; }
      finally { button.disabled = false; }
    });

    document.getElementById("saveMusicBtn").addEventListener("click", async () => {
      const trackUrl = normalizeSpotifyTrackUrl(document.getElementById("spotifyTrackUrl").value);
      const status = null;
      if (!trackUrl) { console.warn("Enter a valid Spotify track link."); return; }
      if (!supabase) { console.warn("Admin service is not ready."); return; }
      const button = document.getElementById("saveMusicBtn");
      button.disabled = true;

      const { error } = await supabase.from("site_settings").upsert({
        setting_key: "spotify_track_url", setting_value: trackUrl, updated_at: new Date().toISOString()
      }, { onConflict: "setting_key" });
      button.disabled = false;
      if (error) { console.warn("Could not save music:", error); return; }
      await renderSpotifyTrack(trackUrl);
    });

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
    let announcementRequestController=null;
    let announcementRequestId=0;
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
        loginPanel.classList.remove("hidden");
        dashboard.classList.add("hidden");
        setStatus(loginStatus, "This account is not an administrator.");
        return;
      }

      loginPanel.classList.add("hidden");
      dashboard.classList.remove("hidden");
      isSiteAdmin = true;
      restoreAnnouncementAutosave();
      loadAdminPosts();
      loadVisitorBans();
      loadMusicSettingsIntoAdmin();
      loadGifSettingsIntoAdmin();
      loadSocialLinksIntoAdmin();
      loadProfileBackgroundIntoAdmin();
      loadAnalytics();
      loadAdminPolls();
      loadTemplates();
      loadActivityDashboard();
      loadExtraAdminTools();
      loadAdminSuggestions();
      loadBulkComments();
      const statusInput=document.getElementById("statusMessage");
      fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.status_message&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY}}).then(r=>r.json()).then(rows=>statusInput.value=rows[0]?.setting_value||"").catch(()=>{});
      loadAdminActivityLog();
      bindStorageCleanupTools();
    }

    async function loadAdminActivityLog(){
      if(!supabase||!isSiteAdmin)return;
      const panel=document.getElementById("activityLogList");
      panel.textContent="Loading activity...";
      const {data,error}=await supabase.from("admin_activity_log").select("actor_id,action,entity,entity_id,details,created_at").order("created_at",{ascending:false}).limit(30);
      if(error){panel.textContent="Could not load activity. Run the site hardening SQL migration first.";return;}
      panel.replaceChildren();
      if(!data?.length){panel.textContent="No admin activity recorded yet.";return;}
      data.forEach(entry=>{
        const row=document.createElement("div");
        row.className="activity-log-entry";
        const detail=entry.details?.title||entry.details?.setting_key||"";
        row.textContent=new Date(entry.created_at).toLocaleString()+" — "+entry.action+" "+entry.entity+(entry.entity_id?" #"+entry.entity_id:"")+(detail?" · "+detail:"");
        panel.append(row);
      });
    }

    async function scanStorageCleanup(){
      if(!supabase||!isSiteAdmin)return;
      const status=document.getElementById("storageCleanupStatus");
      const list=document.getElementById("storageCleanupList");
      const days=Math.min(3650,Math.max(7,Number(document.getElementById("storageCleanupAge").value)||30));
      status.textContent="Scanning for unreferenced files...";
      list.replaceChildren();
      const {data,error}=await supabase.rpc("get_storage_cleanup_candidates",{p_older_than_days:days});
      if(error){status.textContent="Could not scan storage. Run the site hardening SQL migration first. "+error.message;return;}
      status.textContent=data?.length?data.length+" unused file(s) older than "+days+" days. Review before deleting.":"No unused files older than "+days+" days were found.";
      (data||[]).forEach(file=>{
        const row=document.createElement("div");
        row.className="storage-cleanup-entry";
        const label=document.createElement("span");
        label.textContent=file.name+" · "+new Date(file.created_at).toLocaleDateString();
        const remove=document.createElement("button");
        remove.type="button";remove.className="action danger";remove.textContent="Delete";
        remove.addEventListener("click",async()=>{
          if(!confirm("Permanently delete this unused file?\n"+file.name))return;
          remove.disabled=true;
          const {error:removeError}=await supabase.storage.from("announcements").remove([file.name]);
          if(removeError){status.textContent="Could not delete "+file.name+": "+removeError.message;remove.disabled=false;return;}
          await supabase.rpc("record_admin_activity",{p_action:"storage_file_deleted",p_entity:"storage.objects",p_entity_id:file.name,p_details:{created_at:file.created_at}});
          await scanStorageCleanup();
          await loadAdminActivityLog();
        });
        row.append(label,remove);list.append(row);
      });
    }

    function bindStorageCleanupTools(){
      const scan=document.getElementById("scanStorageBtn");
      const refresh=document.getElementById("refreshActivityLogBtn");
      if(scan&&!scan.dataset.bound){scan.dataset.bound="1";scan.addEventListener("click",scanStorageCleanup);}
      if(refresh&&!refresh.dataset.bound){refresh.dataset.bound="1";refresh.addEventListener("click",loadAdminActivityLog);}
    }

    document.body.classList.add("custom-cursor");
    (() => {
      const cursor=document.getElementById("customCursor");
      let targetX=innerWidth/2,targetY=innerHeight/2,currentX=targetX,currentY=targetY,frame=0;
      const spotify=document.getElementById("spotifyPlayer");
      function animateCursor(){
        frame=0;currentX+=(targetX-currentX)*0.28;currentY+=(targetY-currentY)*0.28;
        cursor.style.left=currentX+"px";cursor.style.top=currentY+"px";
        if(Math.abs(targetX-currentX)>0.15||Math.abs(targetY-currentY)>0.15)frame=requestAnimationFrame(animateCursor);
      }
      document.addEventListener("pointermove",e=>{
        targetX=e.clientX;targetY=e.clientY;
        const rect=spotify&&!spotify.classList.contains("hidden")?spotify.getBoundingClientRect():null;
        const overSpotify=rect&&targetX>=rect.left-14&&targetX<=rect.right+14&&targetY>=rect.top-14&&targetY<=rect.bottom+14;
        cursor.style.display=overSpotify?"none":"block";
        if(!frame)frame=requestAnimationFrame(animateCursor);
      },{passive:true});
      document.addEventListener("pointerleave",()=>{cursor.style.display="none";});
      document.addEventListener("pointerenter",()=>{cursor.style.display="block";});
    })();

    async function refreshVisitorCount(){
      const output=document.getElementById("visitorCount");
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/rpc/get_site_analytics",{
          method:"POST",
          headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
          body:"{}",
          cache:"no-store"
        });
        if(!response.ok)throw new Error("Analytics RPC returned HTTP "+response.status);
        const metrics=await response.json();
        output.textContent=Number(metrics?.unique_visitors||0).toLocaleString();
      }catch(error){
        output.textContent="—";
        console.warn("Visitor counter unavailable:",error);
      }
    }
    async function trackVisit(){
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/page_visits",{
          method:"POST",
          headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},
          body:JSON.stringify({visitor_id:visitorId})
        });
        if(!response.ok)throw new Error("Visit insert returned HTTP "+response.status);
      }catch(error){console.warn("Could not record visit:",error);}
      await refreshVisitorCount();
    }
    // Record one visit per tab session, but always fetch the aggregate count.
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
        const aggregate = await fetch(SUPABASE_URL + "/rest/v1/rpc/get_online_member_count", {
          method: "POST", headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ p_active_within_seconds: 75 }), cache: "no-store"
        });
        if (aggregate.ok) count.textContent = Number(await aggregate.json() || 0).toLocaleString();
        else {
          const cutoff = new Date(Date.now() - 75000).toISOString();
          const response = await fetch(SUPABASE_URL + "/rest/v1/online_members?select=visitor_id&last_seen=gt." + encodeURIComponent(cutoff), {
            method: "HEAD", headers: { apikey: SUPABASE_ANON_KEY, Prefer: "count=exact" }, cache: "no-store"
          });
          const total = Number((response.headers.get("content-range") || "").split("/").pop());
          if (!response.ok || !Number.isFinite(total)) throw new Error("Could not read online member count");
          count.textContent = total.toLocaleString();
        }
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
      if(value){
        try{
          const parsed=new URL(value);
          if(parsed.protocol!=="https:"||parsed.hostname!=="rpihduffjazxxgzaalvd.supabase.co")return;
          document.documentElement.style.setProperty("--profile-background",'url("'+parsed.href+'")');
          document.body.classList.add("has-profile-background");
        }catch(e){console.warn("Invalid profile background URL:",e);}
      }else{
        document.documentElement.style.removeProperty("--profile-background");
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

    // Compress large JPEG/PNG uploads to WebP in the browser. Animated GIFs,
    // SVGs, and other formats are left untouched to preserve their behavior.
    async function optimizeImageUpload(file){
      if(!file||!["image/jpeg","image/png"].includes(file.type)||file.size<300*1024)return file;
      if(typeof createImageBitmap!=="function")return file;
      let bitmap;
      try{
        bitmap=await createImageBitmap(file);
        const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
        const width=Math.max(1,Math.round(bitmap.width*scale));
        const height=Math.max(1,Math.round(bitmap.height*scale));
        const canvas=document.createElement("canvas");
        canvas.width=width;canvas.height=height;
        const context=canvas.getContext("2d",{alpha:true});
        if(!context)return file;
        context.drawImage(bitmap,0,0,width,height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",0.82));
        if(!blob||blob.size>=file.size*0.95)return file;
        const base=file.name.replace(/\.[^.]+$/,"");
        return new File([blob],base+".webp",{type:"image/webp",lastModified:Date.now()});
      }catch(error){
        console.warn("Image optimization skipped:",error);
        return file;
      }finally{if(bitmap)bitmap.close();}
    }

    document.getElementById("uploadProfileBackgroundBtn").addEventListener("click",async()=>{
      const file=document.getElementById("profileBackgroundFile").files[0];
      const button=document.getElementById("uploadProfileBackgroundBtn");
      if(!supabase){console.warn("Log in first.");return;}
      if(!file){return;}
      if(file.type!=="image/png"&&!file.name.toLowerCase().endsWith(".png")){console.warn("Only PNG images are supported.");return;}
      if(file.size>8*1024*1024){console.warn("The PNG must be 8 MB or smaller.");return;}
      button.disabled=true;
      try{
        const optimizedFile=await optimizeImageUpload(file);
        const extension=optimizedFile.type==="image/webp"?"webp":"png";
        const path="site-backgrounds/"+crypto.randomUUID()+"."+extension;
        const {error:uploadError}=await supabase.storage.from("announcements").upload(path,optimizedFile,{upsert:false,contentType:optimizedFile.type||"image/png"});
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
    let maintenanceAdminOverride=window.__bdMaintenanceAdminOverride===true;
    if(window.__bdMaintenanceAdminCheck){
      window.__bdMaintenanceAdminCheck.then(isAdmin=>{
        maintenanceAdminOverride=!!isAdmin;
        refreshMaintenanceMode();
      }).catch(()=>{maintenanceAdminOverride=false;});
    }
    async function refreshMaintenanceMode(){
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.maintenance_mode&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!response.ok)throw new Error("Maintenance setting returned HTTP "+response.status);
        const rows=await response.json();
        const active=rows[0]?.setting_value==="true";
        document.documentElement.classList.toggle("bd-maintenance-active",active&&!maintenanceAdminOverride);
      }catch(error){console.warn("Could not refresh maintenance status:",error);}
    }
    refreshMaintenanceMode();
    setInterval(()=>{if(!document.hidden)refreshMaintenanceMode();},15000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshMaintenanceMode();});
    document.getElementById("saveStatusBtn").addEventListener("click",async()=>{
      const value=document.getElementById("statusMessage").value.trim();const out=document.getElementById("statusSaveResult");
      if(!supabase){out.textContent="Log in first.";return;}
      const {error}=await supabase.from("site_settings").upsert({setting_key:"status_message",setting_value:value,updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      out.textContent=error?"Could not save: "+error.message:"Status updated.";if(!error)loadSiteStatus();
    });

    async function loadAnalytics(){
      if(!supabase)return;
      const panel=document.getElementById("analyticsPanel");
      try{
        const weekAgo=new Date(Date.now()-7*86400000).toISOString();
        const [metrics,posts,weekVisits,scheduled,polls,views,comments,reports]=await Promise.all([
          supabase.rpc("get_site_analytics"),
          supabase.from("announcements").select("id",{count:"exact",head:true}),
          supabase.from("page_visits").select("id",{count:"exact",head:true}).gte("created_at",weekAgo),
          supabase.from("announcements").select("id",{count:"exact",head:true}).not("scheduled_at","is",null).gt("scheduled_at",new Date().toISOString()),
          supabase.from("site_polls").select("id",{count:"exact",head:true}),
          supabase.from("announcement_views").select("id",{count:"exact",head:true}),
          supabase.from("announcement_comments").select("id",{count:"exact",head:true}),
          supabase.from("announcement_comment_reports").select("id",{count:"exact",head:true})
        ]);
        if(metrics.error)throw metrics.error;
        const unique=Number(metrics.data?.unique_visitors||0),today=Number(metrics.data?.visits_24h||0);
        panel.replaceChildren();
        const formatMetric=value=>{
          if(value===null||value===undefined||value==="—")return "—";
          const numeric=Number(value);
          return Number.isFinite(numeric)?numeric.toLocaleString():"—";
        };
        [["Unique visitors",unique],["Visits (24h)",today],["Visits (7d)",weekVisits.error?"—":weekVisits.count??0],["Announcements",posts.error?"—":posts.count??0],["Scheduled",scheduled.error?"—":scheduled.count??0],["Active polls",polls.error?"—":polls.count??0],["Announcement views",views.error?"—":views.count??0],["Comments",comments.error?"—":comments.count??0],["Reports",reports.error?"—":reports.count??0]].forEach(([label,value])=>{
          const m=document.createElement("div");m.className="metric";m.textContent=label;
          const n=document.createElement("strong");n.textContent=formatMetric(value);
          m.append(n);panel.append(m);
        });
      }catch(e){panel.textContent="Analytics tables are not configured yet.";}
    }


    function renderAnnouncementText(value){
      const escaped=String(value).replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
      return escaped.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*(.+?)\*/g,"<em>$1</em>").replace(/\[(.{1,120})\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\n/g,"<br>");
    }
    async function recordAnnouncementView(id){
      try {
        const optimized = await fetch(SUPABASE_URL + "/rest/v1/rpc/record_announcement_view", {
          method: "POST", headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ p_announcement_id: String(id), p_visitor_id: visitorId }), cache: "no-store"
        });
        if (optimized.ok) return Number(await optimized.json());
        const insert = await fetch(SUPABASE_URL + "/rest/v1/announcement_views?on_conflict=announcement_id,visitor_id", {
          method: "POST", headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({ announcement_id: String(id), visitor_id: visitorId })
        });
        if (!insert.ok) return null;
        const count = await fetch(SUPABASE_URL + "/rest/v1/rpc/get_announcement_view_count", {
          method: "POST", headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ p_announcement_id: String(id) }), cache: "no-store"
        });
        return count.ok ? Number(await count.json()) : null;
      } catch (error) { return null; }
    }
    // Only record a view once an announcement is actually near the viewport.
    // This avoids two Supabase requests for every off-screen card on initial load.
    const announcementViewObserver = "IntersectionObserver" in window
      ? new IntersectionObserver(entries => {
          entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            announcementViewObserver.unobserve(entry.target);
            const id = entry.target.dataset.announcementId;
            const views = entry.target.querySelector(".post-stat");
            if (id) recordAnnouncementView(id).then(count => {
              if (count !== null && views) views.textContent = count + " views";
            });
          });
        }, { rootMargin: "250px 0px" })
      : null;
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
    function clearBouncingCats(){
      if(bouncingCatsFrame)cancelAnimationFrame(bouncingCatsFrame);
      bouncingCatsFrame=null;
      if(bouncingCatsLayer)bouncingCatsLayer.remove();
      bouncingCatsLayer=null;
    }
    function applySiteEvent(raw){
      let event={events:[]};
      try{event=typeof raw==="string"?JSON.parse(raw):raw||event;}catch(e){}
      const rawModes=Array.isArray(event?.events)?event.events:(event?.mode&&event.mode!=="off"?[event.mode]:[]);
      const modes=rawModes.map(mode=>mode==="tornado"?"bouncing-cats":mode);
      activeSiteEvents=new Set(modes.filter(mode=>mode==="rainbow"||mode==="bouncing-cats"));
      const countInput=document.getElementById("bouncingCatsCount");
      if(countInput&&Number.isFinite(Number(event.count)))countInput.value=String(Math.max(1,Math.min(200,Number(event.count))));
      document.body.classList.toggle("rainbow-event",activeSiteEvents.has("rainbow"));
      document.documentElement.classList.toggle("rainbow-event",activeSiteEvents.has("rainbow"));
      if(activeSiteEvents.has("bouncing-cats")){
        const eventId=String(event.id||"legacy-bouncing-cats");
        if(bouncingCatsLayer&&bouncingCatsLayer.dataset.eventId===eventId)return;
        clearBouncingCats();
        activeBouncingCatsId=eventId;
        bouncingCatsLayer=document.createElement("div");
        bouncingCatsLayer.className="bouncing-cat-cubes";
        bouncingCatsLayer.dataset.eventId=eventId;
        bouncingCatsLayer.setAttribute("aria-hidden","true");
        const count=Math.max(1,Math.min(200,Number.parseInt(event.count,10)||72));
        const cubes=[];
        for(let i=0;i<count;i++){
          const icon=document.createElement("img");
          icon.src="/cat-icon.svg?v=bouncing-cats";
          icon.alt="";
          icon.className="bouncing-cat-cube";
          const size=32+Math.random()*32;
          const cube={el:icon,size,x:Math.random()*Math.max(1,innerWidth-size),y:Math.random()*Math.max(1,innerHeight-size),vx:(Math.random()<.5?-1:1)*(1.2+Math.random()*2.4),vy:(Math.random()<.5?-1:1)*(1.2+Math.random()*2.4)};
          icon.style.width=size+"px";
          icon.style.height=size+"px";
          bouncingCatsLayer.append(icon);
          cubes.push(cube);
        }
        document.documentElement.append(bouncingCatsLayer);
        const bounce=()=>{
          if(!bouncingCatsLayer||!activeSiteEvents.has("bouncing-cats"))return;
          const maxX=innerWidth,maxY=innerHeight;
          for(const cube of cubes){
            let bounced=false;
            cube.x+=cube.vx;cube.y+=cube.vy;
            if(cube.x<=0){cube.x=0;cube.vx=Math.abs(cube.vx);bounced=true;}
            else if(cube.x+cube.size>=maxX){cube.x=Math.max(0,maxX-cube.size);cube.vx=-Math.abs(cube.vx);bounced=true;}
            if(cube.y<=0){cube.y=0;cube.vy=Math.abs(cube.vy);bounced=true;}
            else if(cube.y+cube.size>=maxY){cube.y=Math.max(0,maxY-cube.size);cube.vy=-Math.abs(cube.vy);bounced=true;}
            cube.el.style.transform="translate3d("+cube.x+"px,"+cube.y+"px,0)";
            if(bounced)playCatBounceSound();
          }
          bouncingCatsFrame=requestAnimationFrame(bounce);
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
      const count=Math.max(1,Math.min(200,Number.parseInt(countInput?.value,10)||72));
      const event={events:[...modes],count,id:modes.has("bouncing-cats")?(activeBouncingCatsId||crypto.randomUUID()):null};
      const {error}=await supabase.from("site_settings").upsert({setting_key:EVENT_SETTING_KEY,setting_value:JSON.stringify(event),updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      buttonIds.forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=false;});
      const status=document.getElementById("eventStatus");
      if(error){status.textContent="Could not update event: "+error.message;return;}
      applySiteEvent(event);
      status.textContent=event.events.length?("Active events: "+event.events.map(x=>x==="rainbow"?"Rainbow mode":"Bouncing Cat Cubes").join(" + ")+"."):"All events stopped.";
    }
    document.getElementById("startRainbowEvent").addEventListener("click",()=>setSiteEvent("rainbow",true));
    document.getElementById("stopRainbowEvent").addEventListener("click",()=>setSiteEvent("rainbow",false));
    document.getElementById("startBouncingCatsEvent").addEventListener("click",()=>setSiteEvent("bouncing-cats",true));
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
      const show=(id,data,error,format)=>{const el=document.getElementById(id);el.innerHTML="";if(error){el.textContent="Run the expanded-features SQL migration to enable this section.";return;}if(!data?.length){el.textContent="Nothing here yet.";return;}data.forEach(item=>{const line=document.createElement("div");line.className="tool-row";line.textContent=format(item);el.append(line);});};
      show("draftList",drafts.data,drafts.error,x=>x.title||"Untitled draft");
      show("scheduleCalendar",scheduled.data,scheduled.error,x=>new Date(x.scheduled_at).toLocaleString()+" — "+x.title);
      show("reportList",reports.data,reports.error,x=>"Comment #"+x.comment_id+" · "+x.reason+" · "+new Date(x.created_at).toLocaleString());
      show("banHistoryList",history.data,history.error,x=>x.action.toUpperCase()+" · "+x.visitor_id+" · "+new Date(x.changed_at).toLocaleString());
    }

    async function loadAdminSuggestions(){
      if(!supabase||!isSiteAdmin)return;
      const host=document.getElementById("suggestionAdminList");if(!host)return;
      host.textContent="Loading suggestions...";
      const {data,error}=await supabase.from("community_suggestions").select("id,display_name,suggestion,status,created_at").order("created_at",{ascending:false}).limit(100);
      host.replaceChildren();
      if(error){host.textContent="Run community-upgrades.sql first: "+error.message;return;}
      if(!data?.length){host.textContent="No suggestions yet.";return;}
      data.forEach(item=>{
        const row=document.createElement("div");row.className="suggestion-admin-row";
        const main=document.createElement("div");main.className="suggestion-admin-main";
        const heading=document.createElement("strong");heading.textContent=item.display_name||"Guest";
        const date=document.createElement("small");date.textContent=new Date(item.created_at).toLocaleString();
        const body=document.createElement("p");body.textContent=item.suggestion;main.append(heading,date,body);
        const controls=document.createElement("div");controls.className="suggestion-admin-controls";
        const state=document.createElement("select");
        [["new","New"],["reviewed","Reviewed"],["accepted","Accepted"],["declined","Declined"]].forEach(([value,label])=>state.add(new Option(label,value)));
        state.value=item.status||"new";
        state.addEventListener("change",async()=>{
          state.disabled=true;
          const {error:updateError}=await supabase.from("community_suggestions").update({status:state.value}).eq("id",item.id);
          if(updateError){alert("Could not update suggestion: "+updateError.message);state.value=item.status||"new";}
          else item.status=state.value;
          state.disabled=false;
        });
        const remove=document.createElement("button");remove.type="button";remove.className="action danger";remove.textContent="Delete";
        remove.addEventListener("click",async()=>{
          if(!confirm("Delete this suggestion?"))return;
          remove.disabled=true;
          const {error:deleteError}=await supabase.from("community_suggestions").delete().eq("id",item.id);
          if(deleteError){alert("Could not delete suggestion: "+deleteError.message);remove.disabled=false;}
          else row.remove();
        });
        controls.append(state,remove);row.append(main,controls);host.append(row);
      });
    }

    async function loadBulkComments(){
      if(!supabase||!isSiteAdmin)return;
      const host=document.getElementById("bulkCommentList"),status=document.getElementById("bulkCommentsStatus");
      if(!host||!status)return;
      status.textContent="Loading comments...";host.replaceChildren();
      const {data,error}=await supabase.from("announcement_comments").select("id,announcement_id,author_name,body,created_at").order("created_at",{ascending:false}).limit(150);
      if(error){status.textContent="Could not load comments: "+error.message;return;}
      if(!data?.length){status.textContent="No comments to moderate.";return;}
      data.forEach(item=>{
        const row=document.createElement("label");row.className="bulk-comment-row";
        const checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.value=String(item.id);checkbox.className="bulk-comment-check";
        checkbox.addEventListener("change",updateBulkCommentSelection);
        const content=document.createElement("span");content.className="bulk-comment-content";
        const author=document.createElement("strong");author.textContent=item.author_name||"Guest";
        const date=document.createElement("small");date.textContent=new Date(item.created_at).toLocaleString();
        const body=document.createElement("span");body.textContent=String(item.body||"").slice(0,180);
        content.append(author,date,body);row.append(checkbox,content);host.append(row);
      });
      updateBulkCommentSelection();status.textContent=data.length+" recent comments shown.";
    }

    function updateBulkCommentSelection(){
      const checks=[...document.querySelectorAll("#bulkCommentList .bulk-comment-check")];
      const selected=checks.filter(check=>check.checked).length;
      const status=document.getElementById("bulkCommentsStatus"),button=document.getElementById("deleteSelectedBulkComments"),all=document.getElementById("selectAllBulkComments");
      if(button)button.disabled=selected===0;
      if(all){all.checked=checks.length>0&&selected===checks.length;all.indeterminate=selected>0&&selected<checks.length;}
      if(status&&checks.length)status.textContent=selected+" selected · "+checks.length+" recent comments shown.";
    }

    document.getElementById("refreshBulkComments").addEventListener("click",loadBulkComments);
    document.getElementById("selectAllBulkComments").addEventListener("change",event=>{
      document.querySelectorAll("#bulkCommentList .bulk-comment-check").forEach(check=>check.checked=event.target.checked);
      updateBulkCommentSelection();
    });
    document.getElementById("deleteSelectedBulkComments").addEventListener("click",async()=>{
      if(!supabase||!isSiteAdmin)return;
      const ids=[...document.querySelectorAll("#bulkCommentList .bulk-comment-check:checked")].map(check=>check.value);
      if(!ids.length)return;
      if(!confirm("Delete "+ids.length+" selected comments? Replies attached to deleted comments may also be removed by the database."))return;
      const button=document.getElementById("deleteSelectedBulkComments");button.disabled=true;
      const {error}=await supabase.from("announcement_comments").delete().in("id",ids);
      if(error){alert("Could not delete selected comments: "+error.message);button.disabled=false;return;}
      document.getElementById("selectAllBulkComments").checked=false;await loadBulkComments();
    });

    document.getElementById("clearOldReportsBtn").addEventListener("click",async()=>{
      if(!supabase||!isSiteAdmin)return;
      const status=document.getElementById("clearReportsStatus");
      const parsed=Number.parseInt(document.getElementById("reportRetentionDays").value,10);
      const days=Math.min(3650,Math.max(1,Number.isFinite(parsed)?parsed:30));
      if(!confirm("Permanently delete comment reports older than "+days+" days?"))return;
      const button=document.getElementById("clearOldReportsBtn");button.disabled=true;status.textContent="Cleaning up...";
      const {data,error}=await supabase.rpc("clear_old_comment_reports",{p_older_than_days:days});
      status.textContent=error?"Could not clear reports: "+error.message:(Number(data||0)+" old report"+(Number(data||0)===1?"":"s")+" deleted.");
      button.disabled=false;if(!error)await loadExtraAdminTools();
    });

    document.getElementById("suggestionForm").addEventListener("submit",async event=>{
      event.preventDefault();
      const status=document.getElementById("suggestionStatus"),button=document.getElementById("sendSuggestionBtn");
      if(visitorBanState.banned){status.textContent="Your visitor ID is banned from interacting with this website.";return;}
      const text=document.getElementById("suggestionText").value.trim();
      const name=document.getElementById("suggestionName").value.trim().slice(0,32)||"Guest";
      if(text.length<5||text.length>1000){status.textContent="Suggestions must be 5–1000 characters.";return;}
      button.disabled=true;status.textContent="Sending...";
      try{
        const response=await fetch(SUPABASE_URL+"/rest/v1/community_suggestions",{
          method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},
          body:JSON.stringify({visitor_id:visitorId,display_name:name,suggestion:text,status:"new"})
        });
        if(!response.ok){const detail=await response.json().catch(()=>({message:"Could not send suggestion."}));throw new Error(detail.message||detail.details||"Could not send suggestion.");}
        event.target.reset();status.textContent="Suggestion sent. Thank you!";
      }catch(error){status.textContent=error.message||"Could not send suggestion.";}
      finally{button.disabled=false;}
    });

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
      if (append && announcementLoading) return;
      if (!append && announcementRequestController) announcementRequestController.abort();
      announcementLoading = true;
      const requestId = ++announcementRequestId;
      const requestController = new AbortController();
      announcementRequestController = requestController;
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
        const timeout = setTimeout(() => requestController.abort(), 15000);
        let response;
        try {
          response = await fetch(url, { method: "GET", headers: { "Accept": "application/json" }, signal: requestController.signal, cache: "no-store" });
        } finally { clearTimeout(timeout); }

        if (!response.ok) {
          throw new Error("Request failed: " + response.status);
        }

        const data = await response.json();
        if (requestId !== announcementRequestId) return;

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
        const reactionSummaries = new Map();
        if (visibleIds.length) {
          try {
            const summaryResponse = await fetch(SUPABASE_URL + "/rest/v1/rpc/get_announcement_reaction_summaries", {
              method: "POST", headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
              body: JSON.stringify({ p_announcement_ids: visibleIds.map(String), p_visitor_id: visitorId }),
              signal: requestController.signal, cache: "no-store"
            });
            if (summaryResponse.ok) {
              const summaries = await summaryResponse.json();
              summaries.forEach(row => reactionSummaries.set(String(row.announcement_id), { count: Number(row.reaction_count || 0), visitorLiked: row.visitor_liked === true }));
            } else {
              const legacy = await fetch(SUPABASE_URL + "/rest/v1/announcement_reactions?announcement_id=in.(" + visibleIds.map(encodeURIComponent).join(",") + ")&select=announcement_id,visitor_id", {
                headers: { apikey: SUPABASE_ANON_KEY }, signal: requestController.signal, cache: "no-store"
              });
              if (legacy.ok) {
                const rows = await legacy.json();
                visibleIds.forEach(id => {
                  const matches = rows.filter(row => String(row.announcement_id) === String(id));
                  reactionSummaries.set(String(id), { count: matches.length, visitorLiked: matches.some(row => row.visitor_id === visitorId) });
                });
              }
            }
          } catch (error) { if (error.name !== "AbortError") console.warn("Could not load reaction summaries:", error); }
        }
        if (requestId !== announcementRequestId) return;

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
          const historyButton=document.createElement("button");historyButton.type="button";historyButton.className="share-btn";historyButton.textContent="History";
          const historyPanel=document.createElement("div");historyPanel.className="public-edit-history hidden";
          let historyLoaded=false;
          historyButton.addEventListener("click",async()=>{
            historyPanel.classList.toggle("hidden");
            if(historyPanel.classList.contains("hidden")){historyButton.textContent="History";return;}
            historyButton.textContent="Hide history";if(historyLoaded)return;
            historyLoaded=true;historyPanel.textContent="Loading edit history...";
            try{
              const response=await fetch(SUPABASE_URL+"/rest/v1/rpc/get_public_announcement_history",{
                method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
                body:JSON.stringify({p_announcement_id:String(announcement.id)}),cache:"no-store"
              });
              if(!response.ok)throw new Error("History unavailable.");
              const entries=await response.json();historyPanel.replaceChildren();
              if(!Array.isArray(entries)||!entries.length){historyPanel.textContent="No edits recorded.";return;}
              entries.forEach(entry=>{
                const item=document.createElement("div");item.className="edit-history-entry";
                const time=document.createElement("time");time.textContent=new Date(entry.edited_at).toLocaleString();item.append(time);
                const changes=entry.changes||{};
                [["title","Title"],["category","Category"],["message","Message"]].forEach(([key,label])=>{
                  if(!changes[key])return;
                  const line=document.createElement("p");line.className="edit-history-change";
                  line.textContent=label+": "+(changes[key].before||"(empty)")+" → "+(changes[key].after||"(empty)");item.append(line);
                });
                historyPanel.append(item);
              });
            }catch(error){historyPanel.textContent=error.message||"Could not load edit history.";}
          });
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
                if(isAudio||isVideo){el.controls=true;el.preload="none";el.loading="lazy";if(isVideo)el.playsInline=true;}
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
          const reactionKey = String(announcement.id);
          const currentReaction = () => reactionSummaries.get(reactionKey) || { count: 0, visitorLiked: false };
          async function refreshLikes(){
            const summary = currentReaction();
            count.textContent = "♥ " + summary.count;
            react.textContent = summary.visitorLiked ? "Unlike" : "Like";
          }
          react.addEventListener("click",async()=>{
            react.disabled=true;
            try{
              const wasLiked = currentReaction().visitorLiked;
              const url = wasLiked
                ? SUPABASE_URL + "/rest/v1/announcement_reactions?announcement_id=eq." + encodeURIComponent(announcement.id) + "&visitor_id=eq." + encodeURIComponent(visitorId)
                : SUPABASE_URL + "/rest/v1/announcement_reactions";
              const response = await fetch(url, {
                method: wasLiked ? "DELETE" : "POST",
                headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
                body: wasLiked ? undefined : JSON.stringify({ announcement_id: announcement.id, visitor_id: visitorId })
              });
              if (!response.ok) throw new Error("Reaction update failed: " + response.status);
              reactionSummaries.set(reactionKey, { count: Math.max(0, currentReaction().count + (wasLiked ? -1 : 1)), visitorLiked: !wasLiked });
              refreshLikes();
            } catch(error) { console.warn(error); count.textContent = "Like unavailable"; }
            finally { react.disabled = false; }
          });
          const share=document.createElement("button");share.type="button";share.className="share-btn";share.textContent="Share";
          share.addEventListener("click",async()=>{const u=new URL(location.href);u.searchParams.set("announcement",announcement.id);try{await navigator.clipboard.writeText(u.href);share.textContent="Copied";}catch{share.textContent="Copy unavailable";}setTimeout(()=>share.textContent="Share",1500);});
          tools.append(react,count,share,bookmark,views,historyButton);article.append(tools,historyPanel);refreshLikes();
          if(visitorBanState.banned){react.classList.add("hidden");const notice=document.createElement("div");notice.className="comment-status visitor-ban-notice";notice.textContent="You are banned from interacting with this website.";tools.append(notice);}
          const comments=document.createElement("section");comments.className="comments";
          const commentsToggle=document.createElement("button");commentsToggle.type="button";commentsToggle.className="action comments-toggle";commentsToggle.textContent="Comments";
          const commentsContent=document.createElement("div");commentsContent.className="comments-content hidden";
          const commentSort=document.createElement("select");commentSort.className="comments-sort";commentSort.setAttribute("aria-label","Sort comments");
              [["newest","Newest first"],["oldest","Oldest first"],["popular","Most liked"]].forEach(([value,label])=>commentSort.add(new Option(label,value)));
              const commentsList=document.createElement("div");commentsList.className="comments-list";
          const commentForm=document.createElement("form");commentForm.className="comment-form visitor-interaction";
          if(visitorBanState.banned)commentForm.classList.add("hidden");
          const nameInput=document.createElement("input");nameInput.type="text";nameInput.maxLength=32;nameInput.placeholder="Name (optional)";
          const commentInput=document.createElement("textarea");commentInput.maxLength=1000;commentInput.required=true;commentInput.placeholder="Write a comment...";
          const commentGifButton=document.createElement("button");commentGifButton.type="button";commentGifButton.className="reaction-btn gif-picker-trigger";commentGifButton.textContent="GIF";commentGifButton.addEventListener("click",()=>openGifPicker(commentInput));
          const commentSubmit=document.createElement("button");commentSubmit.type="submit";commentSubmit.className="action comment-submit";commentSubmit.textContent="Post comment";
          const commentStatus=document.createElement("div");commentStatus.className="comment-status";
          commentForm.append(nameInput,commentInput,commentGifButton,commentSubmit,commentStatus);
          commentsContent.append(commentSort,commentsList,commentForm);comments.append(commentsToggle,commentsContent);article.append(comments);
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
            // The database moderation trigger can suppress a hateful comment and
            // create a visitor ban. Re-check the server-side ban state to show the
            // visitor why the comment did not appear.
            try{
              const moderation=await fetch(SUPABASE_URL+"/rest/v1/rpc/is_visitor_banned",{
                method:"POST",headers:{...commentHeaders,"Content-Type":"application/json"},
                body:JSON.stringify({p_visitor_id:visitorId}),cache:"no-store"
              });
              if(moderation.ok&&await moderation.json()===true){
                visitorBanState.banned=true;
                await applyVisitorBanState();
                throw new Error("Your comment was blocked by automatic moderation. This visitor ID has been banned.");
              }
            }catch(error){
              if(error.message&&error.message.includes("automatic moderation"))throw error;
            }
          }
          async function loadComments(silent=false){
            if(commentsLoading)return;
            commentsLoading=true;
            if(!silent)commentsList.innerHTML='<div class="comment-status">Loading comments...</div>';
            try{
              const base=SUPABASE_URL+"/rest/v1/announcement_comments?announcement_id=eq."+encodeURIComponent(announcement.id);
              const [commentsResponse,likesResponse]=await Promise.all([
                fetch(base+"&select=id,parent_comment_id,author_name,body,created_at,visitor_id,is_pinned,edited_at&order=created_at.asc",{headers:commentHeaders,cache:"no-store"}),
                fetch(SUPABASE_URL+"/rest/v1/announcement_comment_likes?announcement_id=eq."+encodeURIComponent(announcement.id)+"&select=comment_id,visitor_id",{headers:commentHeaders,cache:"no-store"})
              ]);
              if(!commentsResponse.ok)throw new Error("Comments unavailable: "+await commentsResponse.text());
              if(!likesResponse.ok)throw new Error("Comment likes unavailable: "+await likesResponse.text());
              const rows=await commentsResponse.json(),likes=await likesResponse.json();commentsList.innerHTML="";
              const likesByComment=new Map();
              likes.forEach(like=>{const key=String(like.comment_id);if(!likesByComment.has(key))likesByComment.set(key,[]);likesByComment.get(key).push(like.visitor_id);});
              const children=new Map();
              rows.forEach(row=>{const key=row.parent_comment_id==null?"root":String(row.parent_comment_id);if(!children.has(key))children.set(key,[]);children.get(key).push(row);});
              function sortCommentRows(list){
                return [...list].sort((a,b)=>{
                  const pinned=Number(!!b.is_pinned)-Number(!!a.is_pinned);if(pinned)return pinned;
                  if(commentSort.value==="popular"){
                    const likesA=(likesByComment.get(String(a.id))||[]).length,likesB=(likesByComment.get(String(b.id))||[]).length;
                    if(likesA!==likesB)return likesB-likesA;
                  }
                  const delta=new Date(a.created_at).getTime()-new Date(b.created_at).getTime();
                  return commentSort.value==="oldest"?delta:-delta;
                });
              }
              function renderComment(row,depth=0){
                const item=document.createElement("div");item.className="comment";item.style.marginLeft=depth?"16px":"0";
                const head=document.createElement("div");head.className="comment-head";
                const author=document.createElement("span");author.className="comment-name";author.textContent=row.author_name||"Guest";
                const time=document.createElement("time");time.textContent=new Date(row.created_at).toLocaleString();
                head.append(author,time);
                if(row.is_pinned){const pinned=document.createElement("span");pinned.className="pin-badge";pinned.textContent="Pinned";head.append(pinned);}
                const body=document.createElement("div");body.className="comment-body";renderCommentContent(body,row.body);
                if(row.edited_at){const edited=document.createElement("small");edited.className="comment-edited";edited.textContent="Edited";head.append(edited);}
                const actions=document.createElement("div");actions.className="comment-actions";
                if(String(row.visitor_id||"")===String(visitorId)){
                  const editButton=document.createElement("button");editButton.type="button";editButton.className="reaction-btn";editButton.textContent="Edit";
                  editButton.addEventListener("click",()=>{
                    if(Date.now()-new Date(row.created_at).getTime()>15*60*1000){alert("Comments can only be edited within 15 minutes of posting.");return;}
                    const editor=document.createElement("form");editor.className="comment-form";
                    const input=document.createElement("textarea");input.maxLength=1000;input.required=true;input.value=row.body;
                    const save=document.createElement("button");save.type="submit";save.className="action comment-submit";save.textContent="Save edit";
                    const cancel=document.createElement("button");cancel.type="button";cancel.className="reaction-btn";cancel.textContent="Cancel";cancel.addEventListener("click",()=>editor.remove());
                    const status=document.createElement("div");status.className="comment-status";editor.append(input,save,cancel,status);item.insertBefore(editor,actions);editButton.disabled=true;
                    editor.addEventListener("submit",async event=>{
                      event.preventDefault();const next=input.value.trim();if(next.length<1||next.length>1000){status.textContent="Comments must be 1–1000 characters.";return;}
                      save.disabled=true;status.textContent="Saving...";
                      try{
                        const response=await fetch(SUPABASE_URL+"/rest/v1/rpc/edit_own_announcement_comment",{method:"POST",headers:{...commentHeaders,"Content-Type":"application/json"},body:JSON.stringify({p_comment_id:String(row.id),p_visitor_id:visitorId,p_body:next}),cache:"no-store"});
                        if(!response.ok)throw new Error((await response.text()).slice(0,180)||"Could not edit comment.");
                        await loadComments();
                      }catch(error){status.textContent=error.message;save.disabled=false;}
                    });
                  });
                  actions.append(editButton);
                }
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
                const replyGifButton=document.createElement("button");replyGifButton.type="button";replyGifButton.className="reaction-btn gif-picker-trigger";replyGifButton.textContent="GIF";replyGifButton.addEventListener("click",()=>openGifPicker(replyInput));
                 const replySubmit=document.createElement("button");replySubmit.type="submit";replySubmit.className="action comment-submit";replySubmit.textContent="Post reply";
                const replyStatus=document.createElement("div");replyStatus.className="comment-status";
                replyForm.append(replyName,replyInput,replyGifButton,replySubmit,replyStatus);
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
                sortCommentRows(children.get(String(row.id))||[]).forEach(child=>item.append(renderComment(child,depth+1)));
                return item;
              }
              sortCommentRows(children.get("root")||[]).forEach(row=>commentsList.append(renderComment(row)));
              if(!rows.length)commentsList.innerHTML='<div class="comment-status">No comments yet.</div>';
              if(visitorBanState.banned){
                commentForm.classList.add("hidden");
                const notice=document.createElement("div");notice.className="comment-status visitor-ban-notice";notice.textContent="You are banned from interacting with this website.";commentsContent.append(notice);
              }
              commentsLoaded=true;commentsToggle.textContent="Comments ("+rows.length+")";
            }catch(error){commentsList.innerHTML='<div class="comment-status">Could not load comments. Check the comments and likes SQL setup.</div>';console.warn(error);}
            finally{commentsLoading=false;}
          }
          commentSort.addEventListener("change",()=>{if(commentsLoaded)loadComments();});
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
          if (announcementViewObserver) announcementViewObserver.observe(article);
          else recordAnnouncementView(announcement.id).then(count => {
            if (count !== null) views.textContent = count + " views";
          });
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
        if (requestId === announcementRequestId) {
          announcementLoading = false;
          announcementRequestController = null;
          loadMore.disabled = false;
          if(announcementHasMore&&posts.children.length)loadMore.classList.remove("hidden");
        }
      }
    }
    document.getElementById("loadMoreBtn").addEventListener("click",()=>loadAnnouncements(true));
    document.getElementById("closeLightbox").addEventListener("click",()=>document.getElementById("imageLightbox").close());
    document.getElementById("imageLightbox").addEventListener("click",e=>{if(e.target.id==="imageLightbox")e.currentTarget.close();});
    const DRAFT_KEY="bd_admin_drafts";
    const AUTO_DRAFT_KEY="bd_admin_autosave_v1";
    let autosaveTimer=null, announcementAutosaveRestored=false;
    const draftFields={title:document.getElementById("title"),body:document.getElementById("body"),category:document.getElementById("announcementCategory"),scheduleAt:document.getElementById("scheduleAt"),expiresAt:document.getElementById("expiresAt")};
    function getAnnouncementDraft(){return {title:draftFields.title.value,body:draftFields.body.value,category:draftFields.category.value,scheduleAt:draftFields.scheduleAt.value,expiresAt:draftFields.expiresAt.value,savedAt:Date.now()};}
    function saveAnnouncementAutosave(){
      if(document.getElementById("editingId").value)return;
      const draft=getAnnouncementDraft(),status=document.getElementById("autosaveStatus");
      if(!draft.title.trim()&&!draft.body.trim()){status.textContent="Draft autosave is on.";return;}
      try{localStorage.setItem(AUTO_DRAFT_KEY,JSON.stringify(draft));status.textContent="Autosaved on this device · "+new Date(draft.savedAt).toLocaleTimeString();}
      catch(error){status.textContent="Could not autosave this draft in browser storage.";}
    }
    function scheduleAnnouncementAutosave(){
      const status=document.getElementById("autosaveStatus");
      if(document.getElementById("editingId").value){status.textContent="Autosave is paused while editing a published announcement.";return;}
      status.textContent="Saving draft...";clearTimeout(autosaveTimer);autosaveTimer=setTimeout(saveAnnouncementAutosave,650);
    }
    function restoreAnnouncementAutosave(){
      if(announcementAutosaveRestored)return;announcementAutosaveRestored=true;
      if(draftFields.title.value.trim()||draftFields.body.value.trim())return;
      try{
        const draft=JSON.parse(localStorage.getItem(AUTO_DRAFT_KEY)||"null");
        if(!draft||(!draft.title&&!draft.body))return;
        draftFields.title.value=draft.title||"";draftFields.body.value=draft.body||"";draftFields.category.value=draft.category||"General";
        draftFields.scheduleAt.value=draft.scheduleAt||"";draftFields.expiresAt.value=draft.expiresAt||"";
        document.getElementById("autosaveStatus").textContent="Restored your unsent draft · saved "+new Date(draft.savedAt||Date.now()).toLocaleString();
      }catch(error){console.warn("Could not restore announcement autosave:",error);}
    }
    Object.values(draftFields).forEach(field=>{field.addEventListener("input",scheduleAnnouncementAutosave);field.addEventListener("change",scheduleAnnouncementAutosave);});
    window.addEventListener("pagehide",()=>{if(autosaveTimer){clearTimeout(autosaveTimer);saveAnnouncementAutosave();}});
    document.getElementById("saveDraftBtn").addEventListener("click",()=>{const d=getAnnouncementDraft();const list=JSON.parse(localStorage.getItem(DRAFT_KEY)||"[]");list.unshift(d);localStorage.setItem(DRAFT_KEY,JSON.stringify(list.slice(0,10)));setStatus(postStatus,"Draft saved in this browser.");});
    document.getElementById("loadDraftBtn").addEventListener("click",()=>{const d=JSON.parse(localStorage.getItem(DRAFT_KEY)||"[]")[0];if(!d){setStatus(postStatus,"No saved draft in this browser.");return;}draftFields.title.value=d.title||"";draftFields.body.value=d.body||"";draftFields.category.value=d.category||"General";draftFields.scheduleAt.value=d.scheduleAt||"";draftFields.expiresAt.value=d.expiresAt||"";scheduleAnnouncementAutosave();setStatus(postStatus,"Latest draft loaded.");});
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
        for(const originalFile of files){
          const file=await optimizeImageUpload(originalFile);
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
          const {error:pushError}=await supabase.functions.invoke("send-announcement-push",{body:{type:"announcement",title,body:message,category}});
          if(pushError)console.warn("Announcement was saved, but background push delivery failed:",pushError);
        }

        event.target.reset();
        localStorage.removeItem(AUTO_DRAFT_KEY);
        document.getElementById("autosaveStatus").textContent="Draft cleared after publishing.";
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
        historyButton.addEventListener("click",async()=>{
          const {data,error}=await supabase.from("announcement_edits").select("edited_at,previous_data,new_data").eq("announcement_id",String(announcement.id)).order("edited_at",{ascending:false}).limit(20);
          if(error){alert("Could not load edit history: "+error.message);return;}
          if(!data?.length){alert("No edits recorded for this announcement.");return;}
          const dlg=document.createElement("dialog");dlg.className="preview-dialog admin-history-dialog";
          const heading=document.createElement("h2");heading.textContent="Edit history · "+announcement.title;dlg.append(heading);
          data.forEach(entry=>{
            const item=document.createElement("div");item.className="edit-history-entry";
            const time=document.createElement("time");time.textContent=new Date(entry.edited_at).toLocaleString();item.append(time);
            [["title","Title"],["category","Category"],["body","Message"]].forEach(([key,label])=>{
              const before=entry.previous_data?.[key],after=entry.new_data?.[key];if(before===after)return;
              const line=document.createElement("p");line.className="edit-history-change";
              line.textContent=label+": "+String(before||"(empty)").slice(0,500)+" → "+String(after||"(empty)").slice(0,500);item.append(line);
            });
            dlg.append(item);
          });
          const close=document.createElement("button");close.type="button";close.className="action secondary";close.textContent="Close";close.addEventListener("click",()=>dlg.close());dlg.append(close);
          document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal();
        });
        const notesButton=document.createElement("button");notesButton.type="button";notesButton.textContent="Admin note";notesButton.className="action secondary";
        notesButton.addEventListener("click",async()=>{
          const {data,error}=await supabase.from("community_admin_notes").select("note").eq("announcement_id",String(announcement.id)).maybeSingle();
          if(error){alert("Could not load admin note: "+error.message);return;}
          const dlg=document.createElement("dialog");dlg.className="preview-dialog admin-note-dialog";
          const heading=document.createElement("h2");heading.textContent="Private note · "+announcement.title;
          const field=document.createElement("textarea");field.rows=6;field.maxLength=2000;field.placeholder="Only admins can see this note.";field.value=data?.note||"";
          const status=document.createElement("p");status.className="status";
          const save=document.createElement("button");save.type="button";save.className="action";save.textContent="Save note";
          save.addEventListener("click",async()=>{
            save.disabled=true;
            const note=field.value.trim();
            const result=note
              ? await supabase.from("community_admin_notes").upsert({announcement_id:String(announcement.id),note,updated_at:new Date().toISOString()},{onConflict:"announcement_id"})
              : await supabase.from("community_admin_notes").delete().eq("announcement_id",String(announcement.id));
            status.textContent=result.error?"Could not save note: "+result.error.message:"Private note saved.";
            save.disabled=false;
          });
          const close=document.createElement("button");close.type="button";close.className="action secondary";close.textContent="Close";close.addEventListener("click",()=>dlg.close());
          dlg.append(heading,field,status,save,close);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal();
        });
        actions.append(editButton,pinButton,historyButton,notesButton,deleteButton);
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
    const NOTIFICATION_PREF_KEY="bd_notification_preferences_v1";
    const NOTIFICATION_CATEGORIES=["General","Updates","Projects","News"];
    function getNotificationPreferences(){
      const defaults={announcements:true,polls:true,categories:[...NOTIFICATION_CATEGORIES]};
      try{
        const saved=JSON.parse(localStorage.getItem(NOTIFICATION_PREF_KEY)||"null");
        if(!saved||typeof saved!=="object")return defaults;
        return {announcements:saved.announcements!==false,polls:saved.polls!==false,categories:Array.isArray(saved.categories)?NOTIFICATION_CATEGORIES.filter(category=>saved.categories.includes(category)):[...NOTIFICATION_CATEGORIES]};
      }catch{return defaults;}
    }
    function readNotificationPreferenceControls(){
      return {announcements:document.getElementById("notifyAnnouncements").checked,polls:document.getElementById("notifyPolls").checked,categories:NOTIFICATION_CATEGORIES.filter(category=>document.getElementById("notifyCategory"+category).checked)};
    }
    function loadNotificationPreferenceControls(){
      const prefs=getNotificationPreferences();
      document.getElementById("notifyAnnouncements").checked=prefs.announcements;
      document.getElementById("notifyPolls").checked=prefs.polls;
      NOTIFICATION_CATEGORIES.forEach(category=>document.getElementById("notifyCategory"+category).checked=prefs.categories.includes(category));
    }
    async function saveNotificationPreferencesForEndpoint(endpoint){
      const response=await fetch(SUPABASE_URL+"/rest/v1/rpc/save_push_notification_preferences",{
        method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
        body:JSON.stringify({p_endpoint:endpoint,p_visitor_id:visitorId,p_preferences:getNotificationPreferences()}),cache:"no-store"
      });
      if(!response.ok)throw new Error("Preference sync failed: "+response.status);
      if(await response.json()!==true)throw new Error("Could not match this device's push subscription.");
      return true;
    }
    async function persistNotificationPreferences(){
      const preferences=readNotificationPreferenceControls();
      localStorage.setItem(NOTIFICATION_PREF_KEY,JSON.stringify(preferences));
      const status=document.getElementById("notificationPreferencesStatus");
      status.textContent="Preferences saved on this device.";
      try{
        const registration=await navigator.serviceWorker?.ready;
        const subscription=await registration?.pushManager?.getSubscription();
        if(subscription){await saveNotificationPreferencesForEndpoint(subscription.endpoint);status.textContent="Notification preferences saved.";}
        else status.textContent="Saved. Enable notifications to apply these preferences to background alerts.";
      }catch(error){status.textContent="Saved on this device; run the notification preferences SQL update to sync background alerts.";console.warn(error);}
    }
    loadNotificationPreferenceControls();
    document.querySelectorAll("#notificationPreferences input").forEach(input=>input.addEventListener("change",persistNotificationPreferences));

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
        await saveNotificationPreferencesForEndpoint(details.endpoint);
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
        status.textContent="Allow this device to receive your selected alerts in the background.";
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
                const preferences=getNotificationPreferences();
                const category=["General","Updates","Projects","News"].includes(item.category)?item.category:"General";
                if(preferences.announcements&&preferences.categories.includes(category))playAnnouncementSound();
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
          { event: "*", schema: "public", table: "site_settings", filter: "setting_key=eq.spotify_track_url" },
          (payload) => {
            const updatedUrl = payload.new && payload.new.setting_value;
            if (updatedUrl && normalizeSpotifyTrackUrl(updatedUrl)) {
              renderSpotifyTrack(updatedUrl);
            }
          }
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
  
    async function loadPublicPolls(){
      const host=document.getElementById("publicPolls");if(!host)return;
      try{
        const r=await fetch(SUPABASE_URL+"/rest/v1/site_polls?select=id,question,options,closes_at,created_at,is_active,hide_results_until_closed&order=is_active.desc,created_at.desc&limit=30",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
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
      }catch(error){host.textContent=error.message||"Could not load polls.";}
    }
    loadPublicPolls();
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

    async function loadGlobalCustomization(){
      try{
        const r=await fetch(SUPABASE_URL+"/rest/v1/site_settings?setting_key=eq.site_customization&select=setting_value&limit=1",{headers:{apikey:SUPABASE_ANON_KEY},cache:"no-store"});
        if(!r.ok)return;const rows=await r.json();if(!rows[0])return;
        const cfg=JSON.parse(rows[0].setting_value||"{}");
        if(/^#[0-9a-f]{6}$/i.test(cfg.accent||""))document.documentElement.style.setProperty("--bd-accent",cfg.accent);
        if(/^#[0-9a-f]{6}$/i.test(cfg.background||""))document.documentElement.style.setProperty("--bd-site-bg",cfg.background);
      }catch(e){}
    }
    loadGlobalCustomization();
    document.getElementById("saveSiteCustomization").addEventListener("click",async()=>{
      if(!supabase||!isSiteAdmin)return;
      const accent=document.getElementById("siteAccentColor").value,bg=document.getElementById("siteBackgroundColor").value;
      const {error}=await supabase.from("site_settings").upsert({setting_key:"site_customization",setting_value:JSON.stringify({accent,background:bg}),updated_at:new Date().toISOString()},{onConflict:"setting_key"});
      document.getElementById("customizationStatus").textContent=error?"Could not save: "+error.message:"Site appearance saved for all visitors.";
      if(!error){
        document.documentElement.style.setProperty("--bd-accent",accent);
        document.documentElement.style.setProperty("--bd-site-bg",bg);
        await supabase.rpc("record_admin_activity",{p_action:"updated",p_entity:"site_customization",p_entity_id:null,p_details:{accent,background:bg}});
      }
    });
    document.getElementById("resetSiteCustomization").addEventListener("click",async()=>{
      if(!supabase||!isSiteAdmin)return;
      const {error}=await supabase.from("site_settings").delete().eq("setting_key","site_customization");
      document.getElementById("customizationStatus").textContent=error?"Could not reset: "+error.message:"Global appearance reset.";
      if(!error){document.documentElement.style.removeProperty("--bd-accent");document.documentElement.style.removeProperty("--bd-site-bg");}
    });
    async function loadTemplates(){if(!supabase||!isSiteAdmin)return;const select=document.getElementById("templateSelect"),{data,error}=await supabase.from("announcement_templates").select("id,name").order("name");select.replaceChildren(new Option("Choose a template",""));if(error){document.getElementById("templateStatus").textContent="Run the community-features SQL migration first.";return;}(data||[]).forEach(t=>select.add(new Option(t.name,String(t.id))));}
    document.getElementById("saveTemplateBtn").addEventListener("click",async()=>{if(!supabase||!isSiteAdmin)return;const name=document.getElementById("templateName").value.trim();if(!name){document.getElementById("templateStatus").textContent="Enter a template name.";return;}const {error}=await supabase.from("announcement_templates").insert({name,title:document.getElementById("title").value.trim(),body:document.getElementById("body").value.trim(),category:document.getElementById("announcementCategory").value});document.getElementById("templateStatus").textContent=error?"Could not save template: "+error.message:"Template saved.";if(!error)loadTemplates();});
    document.getElementById("loadTemplateBtn").addEventListener("click",async()=>{if(!supabase||!isSiteAdmin)return;const id=document.getElementById("templateSelect").value;if(!id)return;const {data,error}=await supabase.from("announcement_templates").select("*").eq("id",id).single();if(error){document.getElementById("templateStatus").textContent=error.message;return;}document.getElementById("title").value=data.title;document.getElementById("body").value=data.body;document.getElementById("announcementCategory").value=data.category||"General";document.getElementById("templateStatus").textContent="Template loaded into the announcement editor.";});
    document.getElementById("deleteTemplateBtn").addEventListener("click",async()=>{if(!supabase||!isSiteAdmin)return;const id=document.getElementById("templateSelect").value;if(!id)return;const {error}=await supabase.from("announcement_templates").delete().eq("id",id);document.getElementById("templateStatus").textContent=error?error.message:"Template deleted.";if(!error)loadTemplates();});
    async function loadActivityDashboard(){if(!supabase||!isSiteAdmin)return;const host=document.getElementById("activityDashboard");const [posts,scheduled,polls,templates,comments]=await Promise.all([supabase.from("announcements").select("id",{count:"exact",head:true}),supabase.from("announcements").select("id",{count:"exact",head:true}).not("scheduled_at","is",null).gt("scheduled_at",new Date().toISOString()),supabase.from("site_polls").select("id",{count:"exact",head:true}),supabase.from("announcement_templates").select("id",{count:"exact",head:true}),supabase.from("announcement_comments").select("id",{count:"exact",head:true})]);host.replaceChildren();[["Announcements",posts.count],["Scheduled",scheduled.count],["Polls",polls.count],["Templates",templates.count],["Comments",comments.count]].forEach(([label,value])=>{const m=document.createElement("div");m.className="metric";m.textContent=label;const n=document.createElement("strong");n.textContent=value??"—";m.append(n);host.append(m);});const recent=document.getElementById("recentAdminActivity"),{data,error}=await supabase.from("admin_activity_log").select("action,entity,created_at,details").order("created_at",{ascending:false}).limit(8);recent.replaceChildren();if(error){recent.textContent="Activity log unavailable.";return;}if(!data?.length){recent.textContent="No recent admin activity.";return;}data.forEach(entry=>{const row=document.createElement("div");row.className="activity-log-entry";row.textContent=new Date(entry.created_at).toLocaleString()+" — "+entry.action+" "+entry.entity+(entry.details?.title?" · "+entry.details.title:"");recent.append(row);});}


// Public content tabs: direct button handlers, announcements selected by default.
(function(){
  const buttons=[document.getElementById("announcementsTab"),document.getElementById("pollsTab")];
  const panels=[document.getElementById("announcementsTabPanel"),document.getElementById("pollsTabPanel")];
  if(buttons.some(x=>!x)||panels.some(x=>!x))return;
  function activate(index){
    buttons.forEach((tab,i)=>{
      const active=i===index;
      tab.classList.toggle("active",active);
      tab.setAttribute("aria-selected",String(active));
      tab.tabIndex=active?0:-1;
    });
    panels.forEach((panel,i)=>{
      const active=i===index;
      panel.hidden=!active;
      panel.classList.toggle("hidden",!active);
    });
    if(index===1)loadPublicPolls();
  }
  buttons.forEach((button,index)=>{
    button.addEventListener("click",event=>{event.preventDefault();activate(index);});
    button.addEventListener("keydown",event=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
      event.preventDefault();
      const next=event.key==="Home"?0:event.key==="End"?1:event.key==="ArrowRight"?(index+1)%2:(index+1)%2;
      buttons[next].focus();
      activate(next);
    });
  });
  activate(new URLSearchParams(location.search).get("tab")==="polls"?1:0);
})();
