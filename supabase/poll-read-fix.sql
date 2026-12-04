-- Repair poll question validation and public poll reads on existing installations.
ALTER TABLE public.site_polls DROP CONSTRAINT IF EXISTS site_polls_question_check;
ALTER TABLE public.site_polls ADD CONSTRAINT site_polls_question_check
  CHECK (char_length(btrim(question)) BETWEEN 1 AND 240);
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.site_polls TO anon, authenticated;
DROP POLICY IF EXISTS "Public read active polls" ON public.site_polls;
DROP POLICY IF EXISTS "Authenticated read polls" ON public.site_polls;
CREATE POLICY "Public read active polls" ON public.site_polls FOR SELECT TO anon
  USING (is_active = TRUE);
CREATE POLICY "Authenticated read polls" ON public.site_polls FOR SELECT TO authenticated
  USING (is_active = TRUE OR EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=auth.uid()));
NOTIFY pgrst, 'reload schema';
