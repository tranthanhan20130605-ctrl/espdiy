
-- =====================================
-- ESPDIY DATABASE
-- =====================================

CREATE TABLE IF NOT EXISTS public.espdiy_admins (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.resources (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    version text,
    board text,
    kind text NOT NULL,
    published boolean NOT NULL DEFAULT false,
    files jsonb NOT NULL DEFAULT '[]'::jsonb,
    intro_video_url text,
    wiring_images jsonb NOT NULL DEFAULT '[]'::jsonb,
    usage_instructions text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Bổ sung các cột còn thiếu nếu bảng đã tồn tại.
ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS version text;

ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS board text;

ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS kind text;

ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT false;

ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS files jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS intro_video_url text;

ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS wiring_images jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS usage_instructions text NOT NULL DEFAULT '';

ALTER TABLE public.resources
ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- =====================================
-- ROW LEVEL SECURITY
-- =====================================

ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.espdiy_admins ENABLE ROW LEVEL SECURITY;

-- Kiểm tra tài khoản hiện tại có phải Admin không.
CREATE OR REPLACE FUNCTION public.is_espdiy_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.espdiy_admins
        WHERE user_id = (SELECT auth.uid())
    );
$$;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.resources TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.resources TO authenticated;

GRANT SELECT ON public.espdiy_admins TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_espdiy_admin()
TO authenticated;

-- =====================================
-- RESOURCE POLICIES
-- =====================================

DROP POLICY IF EXISTS
"Public can read published resources"
ON public.resources;

DROP POLICY IF EXISTS
"Public can view published resources"
ON public.resources;

DROP POLICY IF EXISTS
"Admins can read all resources"
ON public.resources;

DROP POLICY IF EXISTS
"Admins can insert resources"
ON public.resources;

DROP POLICY IF EXISTS
"Admins can update resources"
ON public.resources;

DROP POLICY IF EXISTS
"Admins can delete resources"
ON public.resources;

CREATE POLICY "Public can read published resources"
ON public.resources
FOR SELECT
TO anon, authenticated
USING (published = true);

CREATE POLICY "Admins can read all resources"
ON public.resources
FOR SELECT
TO authenticated
USING (public.is_espdiy_admin());

CREATE POLICY "Admins can insert resources"
ON public.resources
FOR INSERT
TO authenticated
WITH CHECK (public.is_espdiy_admin());

CREATE POLICY "Admins can update resources"
ON public.resources
FOR UPDATE
TO authenticated
USING (public.is_espdiy_admin())
WITH CHECK (public.is_espdiy_admin());

CREATE POLICY "Admins can delete resources"
ON public.resources
FOR DELETE
TO authenticated
USING (public.is_espdiy_admin());

-- =====================================
-- ADMIN TABLE POLICY
-- =====================================

DROP POLICY IF EXISTS
"Admins can view own admin row"
ON public.espdiy_admins;

CREATE POLICY "Admins can view own admin row"
ON public.espdiy_admins
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- =====================================
-- STORAGE BUCKET
-- =====================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('firmware-files', 'firmware-files', true)
ON CONFLICT (id)
DO UPDATE SET public = true;

DROP POLICY IF EXISTS
"Public can download ESPDIY files"
ON storage.objects;

DROP POLICY IF EXISTS
"Admins can upload ESPDIY files"
ON storage.objects;

DROP POLICY IF EXISTS
"Admins can delete ESPDIY files"
ON storage.objects;

CREATE POLICY "Public can download ESPDIY files"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'firmware-files');

CREATE POLICY "Admins can upload ESPDIY files"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'firmware-files'
    AND public.is_espdiy_admin()
);

CREATE POLICY "Admins can delete ESPDIY files"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'firmware-files'
    AND public.is_espdiy_admin()
);

