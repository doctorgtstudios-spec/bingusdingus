-- Allow authenticated site admins to view comment reports in the admin dashboard.
-- Reports remain private: anon users and non-admin authenticated users get no SELECT access.
ALTER TABLE public.announcement_comment_reports ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.announcement_comment_reports TO authenticated;

DROP POLICY IF EXISTS "Admins read announcement comment reports"
  ON public.announcement_comment_reports;

CREATE POLICY "Admins read announcement comment reports"
  ON public.announcement_comment_reports
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.admin_users AS admins
      WHERE admins.user_id = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';
