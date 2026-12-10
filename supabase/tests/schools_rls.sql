-- Contract tests for public.schools RLS write policies.
-- Verifies that active admins (even with standard JWT role='authenticated')
-- can insert, update, and delete schools, while inactive admins, supervisors,
-- monitors, and parents remain strictly scoped.
--
-- Run through scripts/test-db.sh. All mutations are rolled back.

BEGIN;

SELECT plan(15);

SET LOCAL ROLE postgres;

INSERT INTO public.schools (id, name) VALUES
  ('00000000-0000-4000-8000-000000002801'::uuid, 'RLS School A'),
  ('00000000-0000-4000-8000-000000002802'::uuid, 'RLS School B');

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) VALUES
  ('00000000-0000-4000-8000-000000002901'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'schools.admin@test.local',
   extensions.crypt('AdminSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"admin"}'::jsonb, '{"full_name":"Schools Admin"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000002902'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'schools.inactive@test.local',
   extensions.crypt('AdminSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"admin"}'::jsonb, '{"full_name":"Inactive Admin"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000002903'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'schools.sup@test.local',
   extensions.crypt('SupSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"supervisor"}'::jsonb, '{"full_name":"Supervisor A"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000002904'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'schools.mon@test.local',
   extensions.crypt('MonSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Monitor A"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000002905'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'schools.parent@test.local',
   extensions.crypt('ParentSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Parent A"}'::jsonb, now(), now());

INSERT INTO public.users (id, role, school_id, full_name, active) VALUES
  ('00000000-0000-4000-8000-000000002901'::uuid, 'admin',      NULL, 'Schools Admin',  true),
  ('00000000-0000-4000-8000-000000002902'::uuid, 'admin',      NULL, 'Inactive Admin', false),
  ('00000000-0000-4000-8000-000000002903'::uuid, 'supervisor', NULL, 'Supervisor A',   true),
  ('00000000-0000-4000-8000-000000002904'::uuid, 'monitor',    NULL, 'Monitor A',      true),
  ('00000000-0000-4000-8000-000000002905'::uuid, 'parent',     NULL, 'Parent A',       true);

INSERT INTO public.school_supervisor_assignments (school_id, supervisor_id) VALUES
  ('00000000-0000-4000-8000-000000002801'::uuid, '00000000-0000-4000-8000-000000002903'::uuid);

SET LOCAL ROLE authenticated;

-- ── 1. Active admin with standard Supabase JWT (role='authenticated') ────────

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000002901', 'role', 'authenticated'
)::text, true);

CREATE TEMP TABLE tmp_created_school (id uuid);

SELECT lives_ok(
  $$WITH ins AS (
      INSERT INTO public.schools (name) VALUES ('CEIP Nuevo') RETURNING id
    )
    INSERT INTO tmp_created_school (id) SELECT id FROM ins$$,
  'active admin can insert a school even when JWT top-level role is authenticated'
);

SELECT is(
  (SELECT count(*) FROM public.schools WHERE id IN (SELECT id FROM tmp_created_school)),
  1::bigint,
  'active admin can read back newly inserted school'
);

WITH upd AS (
  UPDATE public.schools
     SET name = 'RLS School A Renamed'
   WHERE id = '00000000-0000-4000-8000-000000002801'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd), 1::bigint, 'active admin can update school name');

WITH del AS (
  DELETE FROM public.schools
   WHERE id IN (SELECT id FROM tmp_created_school)
   RETURNING id
)
SELECT is((SELECT count(*) FROM del), 1::bigint, 'active admin can delete school');

-- ── 2. Inactive admin even with stale JWT role='admin' ───────────────────────

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000002902', 'role', 'admin'
)::text, true);

SELECT throws_ok(
  $$INSERT INTO public.schools (name) VALUES ('Blocked School')$$,
  '42501',
  NULL,
  'inactive admin cannot insert school even with stale admin JWT'
);

WITH upd AS (
  UPDATE public.schools
     SET name = 'Hacked'
   WHERE id = '00000000-0000-4000-8000-000000002801'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd), 0::bigint, 'inactive admin cannot update school');

WITH del AS (
  DELETE FROM public.schools
   WHERE id = '00000000-0000-4000-8000-000000002801'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM del), 0::bigint, 'inactive admin cannot delete school');

-- ── 3. Supervisor assigned to School A only ──────────────────────────────────

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000002903', 'role', 'authenticated'
)::text, true);

SELECT throws_ok(
  $$INSERT INTO public.schools (name) VALUES ('Sup School')$$,
  '42501',
  NULL,
  'supervisor cannot insert school'
);

WITH upd_a AS (
  UPDATE public.schools
     SET name = 'RLS School A Sup'
   WHERE id = '00000000-0000-4000-8000-000000002801'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd_a), 1::bigint, 'assigned supervisor can update assigned school');

WITH upd_b AS (
  UPDATE public.schools
     SET name = 'RLS School B Sup'
   WHERE id = '00000000-0000-4000-8000-000000002802'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd_b), 0::bigint, 'supervisor cannot update unassigned school');

WITH del_a AS (
  DELETE FROM public.schools
   WHERE id = '00000000-0000-4000-8000-000000002801'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM del_a), 0::bigint, 'supervisor cannot delete school');

-- ── 4. Monitor and Parent cannot mutate schools ──────────────────────────────

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000002904', 'role', 'authenticated'
)::text, true);

SELECT throws_ok(
  $$INSERT INTO public.schools (name) VALUES ('Monitor School')$$,
  '42501',
  NULL,
  'monitor cannot insert school'
);

WITH upd_mon AS (
  UPDATE public.schools
     SET name = 'Monitor Edit'
   WHERE id = '00000000-0000-4000-8000-000000002801'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd_mon), 0::bigint, 'monitor cannot update school');

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000002905', 'role', 'authenticated'
)::text, true);

SELECT throws_ok(
  $$INSERT INTO public.schools (name) VALUES ('Parent School')$$,
  '42501',
  NULL,
  'parent cannot insert school'
);

WITH upd_par AS (
  UPDATE public.schools
     SET name = 'Parent Edit'
   WHERE id = '00000000-0000-4000-8000-000000002801'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd_par), 0::bigint, 'parent cannot update school');

SELECT * FROM finish();

ROLLBACK;
