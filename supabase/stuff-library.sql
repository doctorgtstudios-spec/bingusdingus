-- Stuff file library: run once in the Supabase SQL Editor.
-- Public downloads; only authenticated site admins can upload or delete.

INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('stuff-files','stuff-files',true,524288000,NULL)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = NULL;

CREATE TABLE IF NOT EXISTS public.site_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  category TEXT NOT NULL CHECK (category IN ('Modding','Unity','Random stuff')),
  file_name TEXT NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 255),
  storage_path TEXT NOT NULL UNIQUE,
  public_url TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size >= 0 AND file_size <= 524288000),
  content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS site_files_category_created_idx
  ON public.site_files(category, created_at DESC);
CREATE INDEX IF NOT EXISTS site_files_created_idx
  ON public.site_files(created_at DESC);

ALTER TABLE public.site_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_files FROM anon;
GRANT SELECT ON public.site_files TO anon, authenticated;
GRANT INSERT, DELETE ON public.site_files TO authenticated;

DROP POLICY IF EXISTS "Public read site files" ON public.site_files;
CREATE POLICY "Public read site files" ON public.site_files
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Admins upload site files" ON public.site_files;
CREATE POLICY "Admins upload site files" ON public.site_files
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid())
    AND uploaded_by = auth.uid());

DROP POLICY IF EXISTS "Admins delete site files" ON public.site_files;
CREATE POLICY "Admins delete site files" ON public.site_files
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid()));

DROP POLICY IF EXISTS "Admins upload stuff storage" ON storage.objects;
CREATE POLICY "Admins upload stuff storage" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'stuff-files'
    AND EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Admins delete stuff storage" ON storage.objects;
CREATE POLICY "Admins delete stuff storage" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'stuff-files'
    AND EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = auth.uid())
  );

NOTIFY pgrst, 'reload schema';
