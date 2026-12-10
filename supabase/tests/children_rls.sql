-- Contract tests for public.children and public.child_allergens RLS policies.
-- Verifies that active admins and assigned supervisors (with standard JWT
-- role='authenticated' and no legacy users.school_id) can insert/update/read
-- back children and allergens within scope, while inactive admins, unassigned
-- supervisors, monitors, and parents remain blocked.
--
-- Run through scripts/test-db.sh. All mutations are rolled back.

BEGIN;

SELECT plan(17);

SET LOCAL ROLE postgres;

INSERT INTO public.schools (id, name) VALUES
  ('00000000-0000-4000-8000-000000004801'::uuid, 'Children RLS School A'),
  ('00000000-0000-4000-8000-000000004802'::uuid, 'Children RLS School B');

INSERT INTO public.classes (id, name, school_id, is_active) VALUES
  ('00000000-0000-4000-8000-000000004811'::uuid, 'Aula A1', '00000000-0000-4000-8000-000000004801'::uuid, true),
  ('00000000-0000-4000-8000-000000004812'::uuid, 'Aula B1', '00000000-0000-4000-8000-000000004802'::uuid, true);

INSERT INTO public.allergens (id, name) VALUES
  ('00000000-0000-4000-8000-000000004841'::uuid, 'Lactosa');

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) VALUES
  ('00000000-0000-4000-8000-000000004901'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'children.admin@test.local',
   extensions.crypt('AdminSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"admin"}'::jsonb, '{"full_name":"Children Admin"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000004902'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'children.inactive@test.local',
   extensions.crypt('AdminSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"admin"}'::jsonb, '{"full_name":"Inactive Admin"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000004903'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'children.sup@test.local',
   extensions.crypt('SupSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"supervisor"}'::jsonb, '{"full_name":"Supervisor A"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000004904'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'children.mon@test.local',
   extensions.crypt('MonSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Monitor A"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000004905'::uuid, '00000000-0000-0000-0000-000000000000'::uuid,
   'authenticated', 'authenticated', 'children.parent@test.local',
   extensions.crypt('ParentSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Parent A"}'::jsonb, now(), now());

INSERT INTO public.users (id, role, school_id, full_name, active) VALUES
  ('00000000-0000-4000-8000-000000004901'::uuid, 'admin',      NULL, 'Children Admin', true),
  ('00000000-0000-4000-8000-000000004902'::uuid, 'admin',      NULL, 'Inactive Admin', false),
  ('00000000-0000-4000-8000-000000004903'::uuid, 'supervisor', NULL, 'Supervisor A',   true),
  ('00000000-0000-4000-8000-000000004904'::uuid, 'monitor',    NULL, 'Monitor A',      true),
  ('00000000-0000-4000-8000-000000004905'::uuid, 'parent',     NULL, 'Parent A',       true);

INSERT INTO public.school_supervisor_assignments (school_id, supervisor_id) VALUES
  ('00000000-0000-4000-8000-000000004801'::uuid, '00000000-0000-4000-8000-000000004903'::uuid);

INSERT INTO public.monitors (id, user_id, school_id, first_name, last_name, code) VALUES
  ('00000000-0000-4000-8000-000000004831'::uuid, '00000000-0000-4000-8000-000000004904'::uuid,
   '00000000-0000-4000-8000-000000004801'::uuid, 'Ana', 'Monitor', 4321);

INSERT INTO public.children (id, class_id, name) VALUES
  ('00000000-0000-4000-8000-000000004821'::uuid, '00000000-0000-4000-8000-000000004811'::uuid, 'Existing A'),
  ('00000000-0000-4000-8000-000000004822'::uuid, '00000000-0000-4000-8000-000000004812'::uuid, 'Existing B');

SET LOCAL ROLE authenticated;

-- ── 1. Active admin with standard JWT (role='authenticated') ─────────────────

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000004901', 'role', 'authenticated'
)::text, true);

CREATE TEMP TABLE tmp_created_child (id uuid);

SELECT lives_ok(
  $$WITH ins AS (
      INSERT INTO public.children (class_id, name)
      VALUES ('00000000-0000-4000-8000-000000004812'::uuid, 'Nuevo Admin')
      RETURNING id
    )
    INSERT INTO tmp_created_child (id) SELECT id FROM ins$$,
  'active admin with standard JWT can create child in any school with RETURNING'
);

SELECT lives_ok(
  $$SELECT public.set_child_allergens(
      (SELECT id FROM tmp_created_child),
      ARRAY['00000000-0000-4000-8000-000000004841'::uuid]
    )$$,
  'active admin can assign allergens to newly created child'
);

WITH upd AS (
  UPDATE public.children
     SET name = 'Nuevo Admin Editado'
   WHERE id IN (SELECT id FROM tmp_created_child)
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd), 1::bigint, 'active admin can update child');

WITH del AS (
  DELETE FROM public.children
   WHERE id IN (SELECT id FROM tmp_created_child)
   RETURNING id
)
SELECT is((SELECT count(*) FROM del), 1::bigint, 'active admin can delete child');

-- ── 2. Inactive admin even with stale JWT role='admin' ───────────────────────

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000004902', 'role', 'admin'
)::text, true);

SELECT throws_ok(
  $$INSERT INTO public.children (class_id, name)
    VALUES ('00000000-0000-4000-8000-000000004811'::uuid, 'Blocked Inactive')$$,
  '42501',
  NULL,
  'inactive admin cannot insert child even with stale admin JWT'
);

WITH upd AS (
  UPDATE public.children
     SET name = 'Hacked'
   WHERE id = '00000000-0000-4000-8000-000000004821'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd), 0::bigint, 'inactive admin cannot update child');

-- ── 3. Supervisor assigned to School A only ──────────────────────────────────

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000004903', 'role', 'authenticated'
)::text, true);

CREATE TEMP TABLE tmp_sup_child (id uuid);

SELECT lives_ok(
  $$WITH ins AS (
      INSERT INTO public.children (class_id, name)
      VALUES ('00000000-0000-4000-8000-000000004811'::uuid, 'Nuevo Sup A')
      RETURNING id
    )
    INSERT INTO tmp_sup_child (id) SELECT id FROM ins$$,
  'assigned supervisor with standard JWT can create child in assigned school with RETURNING'
);

SELECT lives_ok(
  $$SELECT public.set_child_allergens(
      (SELECT id FROM tmp_sup_child),
      ARRAY['00000000-0000-4000-8000-000000004841'::uuid]
    )$$,
  'assigned supervisor can assign allergens to child in assigned school'
);

WITH upd_a AS (
  UPDATE public.children
     SET name = 'Nuevo Sup A Editado'
   WHERE id IN (SELECT id FROM tmp_sup_child)
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd_a), 1::bigint, 'assigned supervisor can update child in assigned school');

SELECT throws_ok(
  $$INSERT INTO public.children (class_id, name)
    VALUES ('00000000-0000-4000-8000-000000004812'::uuid, 'Blocked Sup B')$$,
  '42501',
  NULL,
  'supervisor cannot create child in unassigned school'
);

SELECT throws_ok(
  $$UPDATE public.children
       SET class_id = '00000000-0000-4000-8000-000000004812'::uuid
     WHERE id IN (SELECT id FROM tmp_sup_child)$$,
  '42501',
  NULL,
  'supervisor cannot move child from assigned school to unassigned school'
);

WITH upd_b AS (
  UPDATE public.children
     SET name = 'Blocked Sup B Rename'
   WHERE id = '00000000-0000-4000-8000-000000004822'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd_b), 0::bigint, 'supervisor cannot update child in unassigned school');

WITH del_a AS (
  DELETE FROM public.children
   WHERE id IN (SELECT id FROM tmp_sup_child)
   RETURNING id
)
SELECT is((SELECT count(*) FROM del_a), 0::bigint, 'supervisor cannot hard-delete child');

-- ── 4. Monitor and Parent cannot mutate children ─────────────────────────────

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000004904', 'role', 'authenticated'
)::text, true);

SELECT throws_ok(
  $$INSERT INTO public.children (class_id, name)
    VALUES ('00000000-0000-4000-8000-000000004811'::uuid, 'Monitor Child')$$,
  '42501',
  NULL,
  'monitor cannot insert child'
);

WITH upd_mon AS (
  UPDATE public.children
     SET name = 'Monitor Edit'
   WHERE id = '00000000-0000-4000-8000-000000004821'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd_mon), 0::bigint, 'monitor cannot update child');

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000004905', 'role', 'authenticated'
)::text, true);

SELECT throws_ok(
  $$INSERT INTO public.children (class_id, name)
    VALUES ('00000000-0000-4000-8000-000000004811'::uuid, 'Parent Child')$$,
  '42501',
  NULL,
  'parent cannot insert child'
);

WITH upd_par AS (
  UPDATE public.children
     SET name = 'Parent Edit'
   WHERE id = '00000000-0000-4000-8000-000000004821'::uuid
   RETURNING id
)
SELECT is((SELECT count(*) FROM upd_par), 0::bigint, 'parent cannot update child');

SELECT * FROM finish();

ROLLBACK;
