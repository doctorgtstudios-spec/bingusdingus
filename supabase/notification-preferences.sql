-- Bingus Dingus: per-device web-push preferences.
-- Run in Supabase SQL Editor before deploying the updated push Edge Function.
-- Safe to re-run.

BEGIN;

ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS notification_preferences JSONB NOT NULL
  DEFAULT '{"announcements":true,"polls":true,"categories":["General","Updates","Projects","News"]}'::jsonb;

CREATE OR REPLACE FUNCTION public.save_push_notification_preferences(
  p_endpoint TEXT,
  p_visitor_id TEXT,
  p_preferences JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  allow_announcements BOOLEAN := TRUE;
  allow_polls BOOLEAN := TRUE;
  allowed_categories JSONB := '["General","Updates","Projects","News"]'::jsonb;
  updated_count INTEGER;
BEGIN
  IF p_endpoint IS NULL OR char_length(p_endpoint) NOT BETWEEN 1 AND 2048
     OR p_visitor_id IS NULL OR char_length(p_visitor_id) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Invalid subscription details' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_preferences->'announcements') = 'boolean' THEN
    allow_announcements := (p_preferences->>'announcements')::BOOLEAN;
  END IF;
  IF jsonb_typeof(p_preferences->'polls') = 'boolean' THEN
    allow_polls := (p_preferences->>'polls')::BOOLEAN;
  END IF;

  IF jsonb_typeof(p_preferences->'categories') = 'array' THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(category)), '[]'::jsonb)
      INTO allowed_categories
    FROM jsonb_array_elements_text(p_preferences->'categories') AS item(category)
    WHERE category = ANY(ARRAY['General','Updates','Projects','News']::TEXT[]);
  END IF;

  UPDATE public.push_subscriptions
  SET notification_preferences = jsonb_build_object(
    'announcements', allow_announcements,
    'polls', allow_polls,
    'categories', allowed_categories
  )
  WHERE endpoint = p_endpoint
    AND visitor_id = p_visitor_id;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.save_push_notification_preferences(TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_push_notification_preferences(TEXT, TEXT, JSONB) TO anon, authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';
