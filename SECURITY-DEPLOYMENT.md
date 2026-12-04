# Bingus Dingus security deployment checklist

This repository can harden the application and database, but infrastructure controls must be enabled in the Cloudflare and Supabase dashboards. Do not paste API tokens or service-role keys into chat or frontend code.

## 1. Apply the database migration

Run `supabase/security-hardening.sql` in Supabase SQL Editor. Review all three audit result sets at the end. Confirm that private tables have RLS enabled and no anonymous SELECT grants. If the migration reports a missing relation or column, stop and inspect the actual schema instead of disabling RLS.

The moderation trigger enforces bans and comment rate limits even when a visitor bypasses the website UI and calls the Supabase REST endpoint directly. Ordinary profanity including "fuck" and "shit" is allowed. Known racial slur spellings and common N-word bait variants are blocked; matching submissions are suppressed and the visitor ID is banned. This is deterministic word-pattern moderation, not an AI classifier, and cannot catch every obfuscated spelling or context.

## 2. Cloudflare DDoS and web protection

Cloudflare's network-level DDoS mitigation is provided at the edge, but verify the zone is active and the site's DNS record is proxied (orange cloud) where applicable.

In the Cloudflare dashboard for the site's zone:
- Security > Settings: enable the available DDoS protections and set Security Level to the recommended/default level.
- Security > WAF: enable Cloudflare Managed Rules and the OWASP Core Ruleset if included in the plan.
- Security > Bots: enable Bot Fight Mode if available; test before enabling stronger bot controls because they can challenge legitimate visitors.
- Security > Events: review blocked/challenged traffic after enabling rules.
- Add a rate-limit rule for abusive bursts to the website hostname and paths. Start conservatively and challenge before blocking.

Important: the browser currently talks directly to the Supabase project hostname for database requests. A Cloudflare WAF rule on the Pages hostname does NOT inspect or rate-limit those Supabase API requests. The SQL comment throttle provides a basic per-visitor-ID limit, but visitor IDs are client-controlled and can be changed. For stronger API-level abuse controls, use Supabase platform controls or put a server-side/Worker API proxy in front of Supabase and stop exposing direct write endpoints.

## 3. Supabase account security

In Supabase Dashboard:
- Authentication > Settings: enable MFA for the administrator account and use an authenticator/passkey where available.
- Enable leaked-password protection if available on the project plan.
- Keep email confirmation enabled if public account registration is ever enabled.
- Review Auth rate limits and CAPTCHA/bot protection settings.
- Keep the service-role key and VAPID private key only in Edge Function secrets. Never add them to GitHub or browser JavaScript.
- Remove any unknown rows from `admin_users` and rotate the administrator password if it may have been exposed.

## 4. Verify

- Test that an ordinary signed-in account cannot read or modify admin-only tables.
- Test that an anonymous visitor cannot read admin users, ban records, push subscription endpoints, drafts, or activity logs.
- Test that an ordinary comment containing permitted profanity still posts.
- Test a racial-slur / N-word-bait test string with a throwaway visitor ID and confirm it is rejected and the ID appears in the admin ban list.
- Confirm the administrator can still sign in and use admin tools.
- Review Cloudflare Security Events and Supabase logs after deployment.

No web application can guarantee that "no matter what" information can never be exposed. Security depends on correct database policies, account hygiene, provider configuration, and ongoing review.