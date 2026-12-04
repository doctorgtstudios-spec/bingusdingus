-- Server-side visitor metrics: return aggregate counts without exposing visit rows.
CREATE OR REPLACE FUNCTION public.get_site_analytics()
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'unique_visitors', COUNT(DISTINCT visitor_id),
    'visits_24h', COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')
  )
  FROM public.page_visits;
$$;

REVOKE ALL ON FUNCTION public.get_site_analytics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_site_analytics() TO anon, authenticated;
