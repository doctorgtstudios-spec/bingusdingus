-- Bingus Dingus security hardening + automatic comment moderation
-- Run in Supabase SQL Editor. Designed to be re-runnable.
-- Review the policy audit queries at the end after running.

-- 1) Admin identity: the browser can only verify its own admin membership.
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_users FROM anon;
GRANT SELECT ON public.admin_users TO authenticated;
DROP POLICY IF EXISTS "Admins can verify own membership" ON public.admin_users;
CREATE POLICY "Admins can verify own membership" ON public.admin_users
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- 2) Private operational tables must never be readable by anonymous visitors.
ALTER TABLE public.visitor_bans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_ban_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_edits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcement_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.visitor_bans FROM anon;
REVOKE ALL ON public.visitor_ban_history FROM anon;
REVOKE ALL ON public.admin_activity_log FROM anon;
REVOKE ALL ON public.announcement_edits FROM anon;
REVOKE ALL ON public.announcement_drafts FROM anon;
REVOKE ALL ON public.push_subscriptions FROM anon;

-- Admin-only access to ban records and history. Recreate known policies tightly.
DROP POLICY IF EXISTS "Admins manage visitor bans" ON public.visitor_bans;
CREATE POLICY "Admins manage visitor bans" ON public.visitor_bans
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()));

DROP POLICY IF EXISTS "Admins view visitor ban history" ON public.visitor_ban_history;
CREATE POLICY "Admins view visitor ban history" ON public.visitor_ban_history
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()));

-- Ensure private drafts and activity are admin-only even if older permissive
-- policies existed. PostgreSQL combines permissive policies with OR, so remove
-- broad policies on these private tables and install one admin policy.
DROP POLICY IF EXISTS "Visitors register push subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Admins manage push subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Admins read activity log" ON public.admin_activity_log;
DROP POLICY IF EXISTS "Admins manage announcement drafts" ON public.announcement_drafts;
DROP POLICY IF EXISTS "Admins view announcement history" ON public.announcement_edits;
DROP POLICY IF EXISTS "Admins manage visitor bans" ON public.visitor_bans;
DROP POLICY IF EXISTS "Admins view visitor ban history" ON public.visitor_ban_history;

DROP POLICY IF EXISTS "Admins manage announcement drafts" ON public.announcement_drafts;
CREATE POLICY "Admins manage announcement drafts" ON public.announcement_drafts
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()));

CREATE POLICY "Admins view announcement history" ON public.announcement_edits
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()));

CREATE POLICY "Admins read activity log" ON public.admin_activity_log
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()));

-- Push subscriptions contain browser endpoints and cryptographic subscription
-- material. Only admins/Edge Functions may read or delete them; visitors may
-- register their own subscription, but cannot enumerate subscriptions.
DROP POLICY IF EXISTS "Visitors register push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Visitors register push subscriptions"
  ON public.push_subscriptions FOR INSERT TO anon,authenticated
  WITH CHECK (
    char_length(visitor_id) BETWEEN 1 AND 80
    AND char_length(endpoint) BETWEEN 1 AND 2048
    AND char_length(p256dh) BETWEEN 1 AND 200
    AND char_length(auth) BETWEEN 1 AND 200
  );
CREATE POLICY "Admins manage push subscriptions"
  ON public.push_subscriptions FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()));

-- 3) Rate-limit comment creation by the client visitor identifier.
CREATE TABLE IF NOT EXISTS public.comment_rate_limits (
  visitor_id TEXT PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  comment_count INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE public.comment_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.comment_rate_limits FROM anon,authenticated;

-- 4) Server-side hate-speech moderation. Ordinary profanity such as "fuck"
-- and "shit" is intentionally not blocked. The checks include direct N-word
-- spellings, spaced/hyphenated "N-word" baiting, and a set of common racial
-- slur spellings. Patterns are built from character codes to avoid reproducing
-- slurs in migration comments or logs.
CREATE OR REPLACE FUNCTION public.moderate_announcement_comment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  body_text TEXT := lower(coalesce(NEW.body,''));
  bait_pattern TEXT;
  hate_pattern TEXT;
  normalized TEXT;
  hit BOOLEAN := FALSE;
BEGIN
  IF NEW.visitor_id IS NULL OR char_length(NEW.visitor_id) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Invalid visitor identifier' USING ERRCODE='22023';
  END IF;
  IF char_length(coalesce(NEW.body,'')) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Comment must contain 1 to 1000 characters' USING ERRCODE='22023';
  END IF;

  -- Existing bans are enforced by the database, not localStorage.
  IF EXISTS (SELECT 1 FROM public.visitor_bans b WHERE b.visitor_id=NEW.visitor_id) THEN
    RAISE EXCEPTION 'This visitor is banned from commenting' USING ERRCODE='42501';
  END IF;

  normalized := regexp_replace(body_text, '[^a-z0-9]+', '', 'g');
  bait_pattern := '(^|[^a-z0-9])(n[[:space:]_.-]*word|n[[:space:]_.-]*[i1!|][[:space:]_.-]*g[[:space:]_.-]*g[[:space:]_.-]*[e3][[:space:]_.-]*r)([^a-z0-9]|$)';
  hate_pattern :=
    '(^|[^a-z0-9])(' ||
    chr(110)||chr(105)||chr(103)||chr(103)||chr(101)||chr(114) || '|' ||
    chr(110)||chr(105)||chr(103)||chr(103)||chr(97) || '|' ||
    chr(99)||chr(104)||chr(105)||chr(110)||chr(107) || '|' ||
    chr(107)||chr(105)||chr(107)||chr(101) || '|' ||
    chr(115)||chr(112)||chr(105)||chr(99) || '|' ||
    chr(119)||chr(101)||chr(116)||chr(98)||chr(97)||chr(99)||chr(107) || '|' ||
    chr(103)||chr(111)||chr(111)||chr(107) ||
    ')([^a-z0-9]|$)';

  hit := body_text ~* bait_pattern OR body_text ~* hate_pattern
    OR normalized ~ ('n'||'i'||'g'||'g'||'e'||'r')
    OR normalized ~ ('n'||'i'||'g'||'g'||'a');

  IF hit THEN
    INSERT INTO public.visitor_bans(visitor_id,reason,banned_by)
    VALUES (NEW.visitor_id,'Automatic moderation: racial slur or targeted racial baiting',NULL)
    ON CONFLICT (visitor_id) DO UPDATE
      SET reason=EXCLUDED.reason;
    RETURN NULL; -- Suppress this row; visitor is banned immediately.
  END IF;

  -- 5 comments per 60 seconds per visitor ID. This is a basic abuse throttle,
  -- not a substitute for edge/network rate limiting.
  INSERT INTO public.comment_rate_limits(visitor_id,window_started_at,comment_count)
  VALUES (NEW.visitor_id,NOW(),1)
  ON CONFLICT(visitor_id) DO UPDATE SET
    window_started_at=CASE
      WHEN public.comment_rate_limits.window_started_at < NOW()-INTERVAL '60 seconds' THEN NOW()
      ELSE public.comment_rate_limits.window_started_at END,
    comment_count=CASE
      WHEN public.comment_rate_limits.window_started_at < NOW()-INTERVAL '60 seconds' THEN 1
      ELSE public.comment_rate_limits.comment_count+1 END;

  IF (SELECT comment_count FROM public.comment_rate_limits WHERE visitor_id=NEW.visitor_id)>5 THEN
    RAISE EXCEPTION 'Please wait before posting another comment' USING ERRCODE='P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS comment_automatic_moderation ON public.announcement_comments;
CREATE TRIGGER comment_automatic_moderation
BEFORE INSERT ON public.announcement_comments
FOR EACH ROW EXECUTE FUNCTION public.moderate_announcement_comment();

-- 5) Tighten ban RPC execution. The function only reveals whether the supplied
-- visitor ID is banned; never grants access to the underlying ban table.
CREATE OR REPLACE FUNCTION public.is_visitor_banned(p_visitor_id TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path=public,pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.visitor_bans
    WHERE visitor_id=p_visitor_id AND char_length(p_visitor_id) BETWEEN 1 AND 80
  );
$$;
REVOKE ALL ON FUNCTION public.is_visitor_banned(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_visitor_banned(TEXT) TO anon,authenticated;

-- 6) Ensure public visitors cannot read operational activity or identity tables.
-- The read-only audit below is the final source of truth for remaining grants.
SELECT n.nspname AS schema_name,c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,c.relforcerowsecurity AS force_rls
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE c.relkind='r' AND n.nspname IN ('public','storage')
ORDER BY n.nspname,c.relname;

SELECT schemaname,tablename,policyname,roles,cmd,qual,with_check
FROM pg_policies
WHERE schemaname IN ('public','storage')
ORDER BY schemaname,tablename,policyname;

SELECT table_schema,table_name,grantee,privilege_type
FROM information_schema.role_table_grants
WHERE table_schema IN ('public','storage')
  AND grantee IN ('anon','authenticated')
ORDER BY table_schema,table_name,grantee,privilege_type;
