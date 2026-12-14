(() => {
  "use strict";
  const INVITE_CODE = "ptqC8Bmf3";
  const API_URL = "https://discord.com/api/v10/invites/" + INVITE_CODE + "?with_counts=true";
  const nameEl = document.getElementById("discordServerName");
  const onlineEl = document.getElementById("discordServerOnline");
  const membersEl = document.getElementById("discordServerMembers");
  const iconEl = document.getElementById("discordServerIcon");
  const fallbackEl = document.getElementById("discordServerIconFallback");
  if (!nameEl || !onlineEl || !membersEl) return;

  const numberFormat = new Intl.NumberFormat();
  let timer = 0;
  let request = null;

  async function refresh() {
    if (document.hidden) return;
    if (request) request.abort();
    request = new AbortController();
    const timeout = setTimeout(() => request?.abort(), 8000);
    try {
      const response = await fetch(API_URL, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: request.signal
      });
      if (!response.ok) throw new Error("Discord returned HTTP " + response.status);
      const invite = await response.json();
      const guild = invite.guild;
      if (!guild?.id || !guild.name) throw new Error("Invite did not include server details.");

      nameEl.textContent = guild.name;
      if (Number.isFinite(invite.approximate_presence_count)) {
        onlineEl.textContent = numberFormat.format(invite.approximate_presence_count);
      } else {
        onlineEl.textContent = "—";
      }
      if (Number.isFinite(invite.approximate_member_count)) {
        membersEl.textContent = numberFormat.format(invite.approximate_member_count);
      } else {
        membersEl.textContent = "—";
      }

      if (guild.icon) {
        const extension = guild.icon.startsWith("a_") ? "gif" : "png";
        iconEl.src = "https://cdn.discordapp.com/icons/" + guild.id + "/" + guild.icon + "." + extension + "?size=128";
        iconEl.hidden = false;
        fallbackEl.hidden = true;
        iconEl.onerror = () => { iconEl.hidden = true; fallbackEl.hidden = false; };
      } else {
        iconEl.hidden = true;
        fallbackEl.hidden = false;
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        console.warn("[Bingus Dingus] Discord invite stats:", error);
      }
    } finally {
      clearTimeout(timeout);
      request = null;
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(refresh, 60000);
    }
  }

  document.addEventListener("visibilitychange", () => {
    clearTimeout(timer);
    if (document.hidden) {
      request?.abort();
      request = null;
    } else {
      refresh();
    }
  });
  refresh();
})();