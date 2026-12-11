-- Bingus Dingus: enable Supabase Realtime for live site updates.
-- Run once in Supabase SQL Editor. Safe to re-run.
-- Includes the core public/community tables; missing optional tables are skipped.

DO $$
DECLARE
  table_name TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'supabase_realtime publication is unavailable; Realtime table publication was not changed.';
    RETURN;
  END IF;

  FOREACH table_name IN ARRAY ARRAY[
    'site_settings',
    'announcements',
    'announcement_comments',
    'announcement_reactions',
    'announcement_comment_likes',
    'announcement_comment_reports',
    'announcement_edits',
    'site_polls',
    'site_poll_votes',
    'site_files',
    'community_suggestions',
    'community_admin_notes',
    'online_members',
    'announcement_views',
    'visitor_bans',
    'visitor_ban_history'
  ]
  LOOP
    IF to_regclass(format('public.%I', table_name)) IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime'
           AND schemaname = 'public'
           AND tablename = table_name
       )
    THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', table_name);
    END IF;
  END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';
