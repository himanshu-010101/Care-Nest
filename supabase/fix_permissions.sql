-- CareNest: Fix "permission denied for table profiles" (42501) and configure Clerk + Supabase access.
-- Run this in Supabase Dashboard -> SQL Editor.
-- Run 001_initial_schema.sql first on a new project.
--
-- Prerequisite in Supabase & Clerk:
-- 1. Enable Clerk as a Third-Party Auth provider in Supabase:
--    Supabase Dashboard -> Authentication -> Sign In / Providers -> Third-Party Auth -> Add Clerk
--    (or configure a Clerk JWT template named "supabase" with claim {"role": "authenticated"}).
-- 2. Without a verified Clerk token carrying role = "authenticated", PostgREST runs as "anon".

-- 1. Grant schema, table, and sequence privileges to Supabase API roles
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON ALL TABLES IN SCHEMA public
  TO authenticated;

GRANT USAGE, SELECT
  ON ALL SEQUENCES IN SCHEMA public
  TO authenticated;

-- Allow reading the public care services catalog
GRANT SELECT ON TABLE public.services TO anon, authenticated;

-- Ensure future tables/sequences created in public also grant privileges to authenticated
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- The onboarding screen searches by email through the restricted RPC.
GRANT EXECUTE ON FUNCTION public.find_profile_by_email(text) TO authenticated;

-- 2. Enable RLS and add Clerk JWT (auth.jwt() ->> 'sub') policies for onboarding tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.elders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carefamily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carefamily_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caretaker_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caretaker_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

-- profiles: users can read/insert/update their own profile (id = Clerk user.id)
DROP POLICY IF EXISTS "profiles_own_select" ON public.profiles;
CREATE POLICY "profiles_own_select"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((auth.jwt() ->> 'sub') = id);

DROP POLICY IF EXISTS "profiles_own_insert" ON public.profiles;
CREATE POLICY "profiles_own_insert"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK ((auth.jwt() ->> 'sub') = id);

DROP POLICY IF EXISTS "profiles_own_update" ON public.profiles;
CREATE POLICY "profiles_own_update"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((auth.jwt() ->> 'sub') = id)
  WITH CHECK ((auth.jwt() ->> 'sub') = id);

-- addresses: users manage their own addresses
DROP POLICY IF EXISTS "addresses_own_all" ON public.addresses;
CREATE POLICY "addresses_own_all"
  ON public.addresses FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'sub') = user_id)
  WITH CHECK ((auth.jwt() ->> 'sub') = user_id);

-- elders: family owner manages their elder records
DROP POLICY IF EXISTS "elders_own_all" ON public.elders;
CREATE POLICY "elders_own_all"
  ON public.elders FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'sub') = family_id)
  WITH CHECK ((auth.jwt() ->> 'sub') = family_id);

-- carefamily: creator manages their carefamily group
DROP POLICY IF EXISTS "carefamily_own_all" ON public.carefamily;
CREATE POLICY "carefamily_own_all"
  ON public.carefamily FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'sub') = created_by)
  WITH CHECK ((auth.jwt() ->> 'sub') = created_by);

-- carefamily_members: member can view/manage own row, and carefamily creator can link members (e.g. linked elder)
DROP POLICY IF EXISTS "carefamily_members_select" ON public.carefamily_members;
CREATE POLICY "carefamily_members_select"
  ON public.carefamily_members FOR SELECT
  TO authenticated
  USING (
    (auth.jwt() ->> 'sub') = user_id
    OR EXISTS (
      SELECT 1 FROM public.carefamily cf
      WHERE cf.id = carefamily_id
        AND cf.created_by = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "carefamily_members_insert" ON public.carefamily_members;
CREATE POLICY "carefamily_members_insert"
  ON public.carefamily_members FOR INSERT
  TO authenticated
  WITH CHECK (
    (auth.jwt() ->> 'sub') = user_id
    OR EXISTS (
      SELECT 1 FROM public.carefamily cf
      WHERE cf.id = carefamily_id
        AND cf.created_by = (auth.jwt() ->> 'sub')
    )
  );

DROP POLICY IF EXISTS "carefamily_members_update" ON public.carefamily_members;
CREATE POLICY "carefamily_members_update"
  ON public.carefamily_members FOR UPDATE
  TO authenticated
  USING (
    (auth.jwt() ->> 'sub') = user_id
    OR EXISTS (
      SELECT 1 FROM public.carefamily cf
      WHERE cf.id = carefamily_id
        AND cf.created_by = (auth.jwt() ->> 'sub')
    )
  )
  WITH CHECK (
    (auth.jwt() ->> 'sub') = user_id
    OR EXISTS (
      SELECT 1 FROM public.carefamily cf
      WHERE cf.id = carefamily_id
        AND cf.created_by = (auth.jwt() ->> 'sub')
    )
  );

-- caretaker_profiles: caretakers manage their own profile; authenticated users can view providers
DROP POLICY IF EXISTS "caretaker_profiles_select" ON public.caretaker_profiles;
CREATE POLICY "caretaker_profiles_select"
  ON public.caretaker_profiles FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "caretaker_profiles_own_insert" ON public.caretaker_profiles;
CREATE POLICY "caretaker_profiles_own_insert"
  ON public.caretaker_profiles FOR INSERT
  TO authenticated
  WITH CHECK ((auth.jwt() ->> 'sub') = id);

DROP POLICY IF EXISTS "caretaker_profiles_own_update" ON public.caretaker_profiles;
CREATE POLICY "caretaker_profiles_own_update"
  ON public.caretaker_profiles FOR UPDATE
  TO authenticated
  USING ((auth.jwt() ->> 'sub') = id)
  WITH CHECK ((auth.jwt() ->> 'sub') = id);

-- caretaker_services: caretakers manage their own services; authenticated users can view
DROP POLICY IF EXISTS "caretaker_services_select" ON public.caretaker_services;
CREATE POLICY "caretaker_services_select"
  ON public.caretaker_services FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "caretaker_services_own_insert" ON public.caretaker_services;
CREATE POLICY "caretaker_services_own_insert"
  ON public.caretaker_services FOR INSERT
  TO authenticated
  WITH CHECK ((auth.jwt() ->> 'sub') = caretaker_id);

DROP POLICY IF EXISTS "caretaker_services_own_update" ON public.caretaker_services;
CREATE POLICY "caretaker_services_own_update"
  ON public.caretaker_services FOR UPDATE
  TO authenticated
  USING ((auth.jwt() ->> 'sub') = caretaker_id)
  WITH CHECK ((auth.jwt() ->> 'sub') = caretaker_id);

DROP POLICY IF EXISTS "caretaker_services_own_delete" ON public.caretaker_services;
CREATE POLICY "caretaker_services_own_delete"
  ON public.caretaker_services FOR DELETE
  TO authenticated
  USING ((auth.jwt() ->> 'sub') = caretaker_id);

-- services: readable by all
DROP POLICY IF EXISTS "services_public_select" ON public.services;
CREATE POLICY "services_public_select"
  ON public.services FOR SELECT
  TO anon, authenticated
  USING (true);
