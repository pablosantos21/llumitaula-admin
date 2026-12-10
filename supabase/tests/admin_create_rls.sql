-- Contract tests for active admin mutations across all domain tables when
-- using a standard Supabase JWT (top-level role='authenticated') and a live
-- public.users schema without users.school_id.
--
-- Run through scripts/test-db.sh. All mutations are rolled back.

BEGIN;

SELECT plan(14);

SET LOCAL ROLE postgres;

INSERT INTO public.schools (id, name) VALUES
  ('00000000-0000-4000-8000-000000003801'::uuid, 'Admin RLS School A');

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) VALUES
  ('00000000-0000-4000-8000-000000003901'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'admin.create@test.local',
   extensions.crypt('AdminSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"admin"}'::jsonb, '{"full_name":"Admin Create"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000003902'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'sup.create@test.local',
   extensions.crypt('SupSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"supervisor"}'::jsonb, '{"full_name":"Sup Create"}'::jsonb, now(), now());

INSERT INTO public.users (id, role, full_name, active) VALUES
  ('00000000-0000-4000-8000-000000003901'::uuid, 'admin',      'Admin Create', true),
  ('00000000-0000-4000-8000-000000003902'::uuid, 'supervisor', 'Sup Create',   true);

INSERT INTO public.school_supervisor_assignments (school_id, supervisor_id) VALUES
  ('00000000-0000-4000-8000-000000003801'::uuid, '00000000-0000-4000-8000-000000003902'::uuid);

SET LOCAL ROLE authenticated;

SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000003901', 'role', 'authenticated'
)::text, true);

CREATE TEMP TABLE tmp_ids (
  class_id uuid,
  child_id uuid,
  allergen_id uuid,
  device_id uuid,
  incident_id uuid,
  menu_id uuid
);

INSERT INTO tmp_ids DEFAULT VALUES;

-- 1. Create class with RETURNING
SELECT lives_ok(
  $$WITH ins AS (
      INSERT INTO public.classes (name, school_id)
      VALUES ('1º Primaria', '00000000-0000-4000-8000-000000003801'::uuid)
      RETURNING id
    )
    UPDATE tmp_ids SET class_id = (SELECT id FROM ins)$$,
  'active admin with standard JWT can create and return class'
);

-- 2. Create child with RETURNING
SELECT lives_ok(
  $$WITH ins AS (
      INSERT INTO public.children (class_id, name)
      VALUES ((SELECT class_id FROM tmp_ids), 'Lucia Test')
      RETURNING id
    )
    UPDATE tmp_ids SET child_id = (SELECT id FROM ins)$$,
  'active admin with standard JWT can create and return child'
);

-- 3. Create allergen with RETURNING
SELECT lives_ok(
  $$WITH ins AS (
      INSERT INTO public.allergens (name)
      VALUES ('Huevo')
      RETURNING id
    )
    UPDATE tmp_ids SET allergen_id = (SELECT id FROM ins)$$,
  'active admin with standard JWT can create and return allergen'
);

-- 4. Assign child allergens via RPC
SELECT lives_ok(
  $$SELECT public.set_child_allergens(
      (SELECT child_id FROM tmp_ids),
      ARRAY[(SELECT allergen_id FROM tmp_ids)]
    )$$,
  'active admin with standard JWT can set child allergens via RPC'
);

-- 5. Create device with RETURNING
SELECT lives_ok(
  $$WITH ins AS (
      INSERT INTO public.devices (school_id, name)
      VALUES ('00000000-0000-4000-8000-000000003801'::uuid, 'Tablet Comedor')
      RETURNING id
    )
    UPDATE tmp_ids SET device_id = (SELECT id FROM ins)$$,
  'active admin with standard JWT can create and return device'
);

-- 6. Generate device config code & delete device
SELECT ok(
  (SELECT public.generate_device_config_code((SELECT device_id FROM tmp_ids))) ~ '^[0-9A-Z]{6}$',
  'active admin with standard JWT can generate device config code'
);

WITH del AS (
  DELETE FROM public.devices
   WHERE id = (SELECT device_id FROM tmp_ids)
   RETURNING id
)
SELECT is((SELECT count(*) FROM del), 1::bigint, 'active admin can delete device');

-- 7. Create incident with RETURNING
SELECT lives_ok(
  $$WITH ins AS (
      INSERT INTO public.incidents (child_id, description)
      VALUES ((SELECT child_id FROM tmp_ids), 'Nota de prueba')
      RETURNING id
    )
    UPDATE tmp_ids SET incident_id = (SELECT id FROM ins)$$,
  'active admin with standard JWT can create and return incident'
);

-- 8. Save normal and special menus via SECURITY INVOKER RPCs
SELECT lives_ok(
  $$UPDATE tmp_ids SET menu_id = public.save_menu_with_schools(
      NULL,
      '{"type":"normal","first_course":"Arroz","second_course":"Pollo","side":"Patatas","salad":"Mixta","dessert":"Fruta"}'::jsonb,
      ARRAY['00000000-0000-4000-8000-000000003801'::uuid],
      date '2026-12-10'
    )$$,
  'active admin with standard JWT can save normal menu via save_menu_with_schools'
);

SELECT lives_ok(
  $$SELECT public.save_special_menus(
      ARRAY['00000000-0000-4000-8000-000000003801'::uuid],
      date '2026-12-10',
      '[{"type":"celiaco","first_course":"Arroz SG","second_course":"Pollo SG"}]'::jsonb
    )$$,
  'active admin with standard JWT can save special menus via save_special_menus'
);

-- 9. Create and delete monitor via RPCs without users.school_id
CREATE TEMP TABLE tmp_mon (payload jsonb);
SELECT lives_ok(
  $$INSERT INTO tmp_mon (payload)
    SELECT public.create_monitor('Maria', 'Lopez', 1122::smallint, '00000000-0000-4000-8000-000000003801'::uuid)$$,
  'active admin with standard JWT can create monitor'
);

SELECT lives_ok(
  format(
    $$SELECT public.delete_monitor(%L::uuid)$$,
    (SELECT payload ->> 'monitor_id' FROM tmp_mon)
  ),
  'active admin with standard JWT can delete monitor'
);

-- 10. Assigned supervisor (without users.school_id) can create class in assigned school
SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000003902', 'role', 'authenticated'
)::text, true);

SELECT lives_ok(
  $$INSERT INTO public.classes (name, school_id)
    VALUES ('2º Primaria', '00000000-0000-4000-8000-000000003801'::uuid)$$,
  'assigned supervisor without users.school_id can create class in assigned school'
);

-- 11. Admin can view created rows and users
SELECT set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-4000-8000-000000003901', 'role', 'authenticated'
)::text, true);

SELECT is(
  (SELECT count(*) FROM public.users WHERE id IN (
    '00000000-0000-4000-8000-000000003901'::uuid,
    '00000000-0000-4000-8000-000000003902'::uuid
  )),
  2::bigint,
  'active admin with standard JWT can query public.users'
);

SELECT * FROM finish();

ROLLBACK;
