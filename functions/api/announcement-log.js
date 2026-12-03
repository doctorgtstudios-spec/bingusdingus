const SUPABASE_URL = "https://rpihduffjazxxgzaalvd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_PsLg0z4u3y6YHUA20XsB8g_E8zgLQX";

function response(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "https://bingusdingus.pages.dev",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "POST, OPTIONS"
    }
  });
}

export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") return response({}, 204);
  if (request.method !== "POST") return response({ error: "Method not allowed." }, 405);

  const webhook = env.DISCORD_ANNOUNCEMENT_WEBHOOK;
  if (!webhook) return response({ error: "Announcement logging is not configured." }, 503);

  let webhookUrl;
  try {
    webhookUrl = new URL(webhook);
    if (!["discord.com", "discordapp.com", "canary.discord.com", "ptb.discord.com"].includes(webhookUrl.hostname) ||
        !webhookUrl.pathname.startsWith("/api/webhooks/")) throw new Error("Invalid webhook");
  } catch {
    return response({ error: "The Discord webhook secret is invalid." }, 500);
  }

  const authorization = request.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return response({ error: "Not authorized." }, 401);

  try {
    const userResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization }
    });
    if (!userResponse.ok) return response({ error: "Not authorized." }, 401);
    const user = await userResponse.json();

    const adminResponse = await fetch(
      SUPABASE_URL + "/rest/v1/admin_users?user_id=eq." + encodeURIComponent(user.id) + "&select=user_id&limit=1",
      { headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization } }
    );
    if (!adminResponse.ok) return response({ error: "Could not verify admin access." }, 403);
    const admins = await adminResponse.json();
    if (!admins.length) return response({ error: "Admin access required." }, 403);

    const data = await request.json();
    const title = String(data.title || "").trim().slice(0, 256);
    const message = String(data.body || "").trim().slice(0, 3500);
    const media = Array.isArray(data.media) ? data.media.slice(0, 5) : [];
    if (!title || !message) return response({ error: "Missing announcement details." }, 400);

    const fields = [
      { name: "Sent by", value: String(user.email || "Admin").slice(0, 256), inline: true },
      { name: "Sent at", value: new Date().toISOString(), inline: true }
    ];
    const links = media
      .map(item => typeof item === "string" ? item : item && item.url)
      .filter(url => typeof url === "string" && /^https:\/\//i.test(url))
      .slice(0, 5);
    if (links.length) fields.push({ name: "Attachments", value: links.join("\n").slice(0, 1024) });

    const discordResponse = await fetch(webhook.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Bingus Dingus Logs",
        embeds: [{
          title: "Announcement published",
          description: message,
          color: 0x777777,
          fields,
          footer: { text: "Bingus Dingus • Announcement Log" },
          timestamp: new Date().toISOString()
        }]
      })
    });
    if (!discordResponse.ok) {
      return response({ error: "Discord rejected the log (" + discordResponse.status + ")." }, 502);
    }
    return response({ ok: true });
  } catch (error) {
    return response({ error: "Could not send announcement log." }, 500);
  }
}
