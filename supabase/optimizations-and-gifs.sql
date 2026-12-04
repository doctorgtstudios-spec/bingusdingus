-- Bingus Dingus: lightweight aggregate RPCs for counters, reactions, and views.
-- Run once in Supabase SQL Editor. Safe to re-run.

BEGIN;

-- Count active sessions in PostgreSQL instead of downloading every visitor row.
CREATE OR REPLACE FUNCTION public.get_online_member_count(
  p_active_within_seconds INTEGER DEFAULT 75
)
RETURNS BIGINT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COUNT(*)::BIGINT
  FROM public.online_members
  WHERE last_seen >= NOW() - make_interval(
    secs => LEAST(GREATEST(COALESCE(p_active_within_seconds, 75), 30), 300)
  );
$$;

REVOKE ALL ON FUNCTION public.get_online_member_count(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_online_member_count(INTEGER) TO anon, authenticated;

-- Return only aggregate reaction counts and whether the supplied visitor has
-- reacted. Raw visitor IDs are not returned to the browser.
CREATE OR REPLACE FUNCTION public.get_announcement_reaction_summaries(
  p_announcement_ids TEXT[],
  p_visitor_id TEXT
)
RETURNS TABLE (
  announcement_id TEXT,
  reaction_count BIGINT,
  visitor_liked BOOLEAN
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH requested AS (
    SELECT DISTINCT unnest(COALESCE(p_announcement_ids, ARRAY[]::TEXT[])) AS announcement_id
  ),
  aggregated AS (
    SELECT
      r.announcement_id::TEXT AS announcement_id,
      COUNT(*)::BIGINT AS reaction_count,
      COALESCE(BOOL_OR(r.visitor_id = p_visitor_id), FALSE) AS visitor_liked
    FROM public.announcement_reactions r
    INNER JOIN requested q ON q.announcement_id = r.announcement_id::TEXT
    GROUP BY r.announcement_id::TEXT
  )
  SELECT
    q.announcement_id,
    COALESCE(a.reaction_count, 0)::BIGINT,
    COALESCE(a.visitor_liked, FALSE)
  FROM requested q
  LEFT JOIN aggregated a ON a.announcement_id = q.announcement_id
  ORDER BY q.announcement_id;
$$;

REVOKE ALL ON FUNCTION public.get_announcement_reaction_summaries(TEXT[], TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_announcement_reaction_summaries(TEXT[], TEXT) TO anon, authenticated;

-- Record a unique announcement view and return its total in one database call.
CREATE OR REPLACE FUNCTION public.record_announcement_view(
  p_announcement_id TEXT,
  p_visitor_id TEXT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  total_views BIGINT;
BEGIN
  IF p_announcement_id IS NULL OR char_length(p_announcement_id) NOT BETWEEN 1 AND 120
     OR p_visitor_id IS NULL OR char_length(p_visitor_id) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Invalid announcement or visitor identifier'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.announcement_views(announcement_id, visitor_id)
  VALUES (p_announcement_id, p_visitor_id)
  ON CONFLICT (announcement_id, visitor_id) DO NOTHING;

  SELECT COUNT(*)::BIGINT
  INTO total_views
  FROM public.announcement_views
  WHERE announcement_id = p_announcement_id;

  RETURN total_views;
END;
$$;

REVOKE ALL ON FUNCTION public.record_announcement_view(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_announcement_view(TEXT, TEXT) TO anon, authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';
