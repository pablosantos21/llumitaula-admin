-- Contract and RLS allow/deny tests for Issue #33 (family registration codes,
-- personal child invitations, email audit, and immediate revocation).
--
-- Run through scripts/test-db.sh. All mutations are rolled back.

BEGIN;

SELECT plan(60);

SET LOCAL ROLE postgres;

-- ── Deterministic fixtures ──────────────────────────────────────────────────

INSERT INTO public.schools (id, name) VALUES
  ('00000000-0000-4000-8000-000000001801'::uuid, 'CEIP Sol A'),
  ('00000000-0000-4000-8000-000000001802'::uuid, 'CEIP Luna B');

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
) VALUES
  ('00000000-0000-4000-8000-000000001901'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'fam.admin@test.local',
   extensions.crypt('AdminSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Fam Admin"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000001902'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'fam.inactive.admin@test.local',
   extensions.crypt('AdminSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Inactive Admin"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000001903'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'fam.sup.a@test.local',
   extensions.crypt('SupSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Supervisor A"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000001904'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'fam.sup.b@test.local',
   extensions.crypt('SupSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Supervisor B"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000001905'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'fam.mon.a@test.local',
   extensions.crypt('MonSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Monitor A"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000001906'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'fam.worker.a@test.local',
   extensions.crypt('WorkerSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Worker A"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000001907'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'madre.nueva@test.local',
   extensions.crypt('ParentSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Madre Nueva"}'::jsonb, now(), now()),
  ('00000000-0000-4000-8000-000000001908'::uuid, '00000000-0000-4000-8000-000000000000'::uuid,
   'authenticated', 'authenticated', 'otro.padre@test.local',
   extensions.crypt('ParentSecret!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Otro Padre"}'::jsonb, now(), now());

INSERT INTO public.users (id, role, school_id, full_name, active) VALUES
  ('00000000-0000-4000-8000-000000001901'::uuid, 'admin',      NULL,                                         'Fam Admin',      true),
  ('00000000-0000-4000-8000-000000001902'::uuid, 'admin',      NULL,                                         'Inactive Admin', false),
  ('00000000-0000-4000-8000-000000001903'::uuid, 'supervisor', '00000000-0000-4000-8000-000000001801'::uuid, 'Supervisor A',   true),
  ('00000000-0000-4000-8000-000000001904'::uuid, 'supervisor', '00000000-0000-4000-8000-000000001802'::uuid, 'Supervisor B',   true),
  ('00000000-0000-4000-8000-000000001905'::uuid, 'monitor',    '00000000-0000-4000-8000-000000001801'::uuid, 'Monitor A',      true),
  ('00000000-0000-4000-8000-000000001906'::uuid, 'worker',     NULL,                                         'Worker A',       true),
  ('00000000-0000-4000-8000-000000001907'::uuid, 'parent',     NULL,                                         'Madre Nueva',    true),
  ('00000000-0000-4000-8000-000000001908'::uuid, 'parent',     NULL,                                         'Otro Padre',     true);

INSERT INTO public.school_supervisor_assignments (school_id, supervisor_id) VALUES
  ('00000000-0000-4000-8000-000000001801'::uuid, '00000000-0000-4000-8000-000000001903'::uuid),
  ('00000000-0000-4000-8000-000000001802'::uuid, '00000000-0000-4000-8000-000000001904'::uuid);

INSERT INTO public.classes (id, name, school_id) VALUES
  ('00000000-0000-4000-8000-000000001811'::uuid, 'Aula Sol 1',  '00000000-0000-4000-8000-000000001801'::uuid),
  ('00000000-0000-4000-8000-000000001812'::uuid, 'Aula Luna 1', '00000000-0000-4000-8000-000000001802'::uuid);

INSERT INTO public.children (id, class_id, name) VALUES
  ('00000000-0000-4000-8000-000000001821'::uuid, '00000000-0000-4000-8000-000000001811'::uuid, 'Lucía Sol'),
  ('00000000-0000-4000-8000-000000001822'::uuid, '00000000-0000-4000-8000-000000001812'::uuid, 'Mateo Luna');

INSERT INTO public.worker_classrooms (worker_id, class_id) VALUES
  ('00000000-0000-4000-8000-000000001906'::uuid, '00000000-0000-4000-8000-000000001811'::uuid);

INSERT INTO public.monitors (id, user_id, school_id, first_name, last_name, code) VALUES
  ('00000000-0000-4000-8000-000000001831'::uuid, '00000000-0000-4000-8000-000000001905'::uuid,
   '00000000-0000-4000-8000-000000001801'::uuid, 'Ana', 'Monitor', 2345);

INSERT INTO public.monitors_schools (monitor_id, school_id) VALUES
  ('00000000-0000-4000-8000-000000001831'::uuid, '00000000-0000-4000-8000-000000001801'::uuid);

-- ── 1. Schema, RLS & privilege surface ──────────────────────────────────────

SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_class
     WHERE oid = to_regclass('public.school_registration_codes')
       AND relrowsecurity
  ),
  'school_registration_codes has RLS enabled'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_class
     WHERE oid = to_regclass('public.parent_invitations')
       AND relrowsecurity
  ),
  'parent_invitations has RLS enabled'
);

SELECT ok(
  NOT has_column_privilege('authenticated', 'public.parent_invitations', 'code_hash', 'SELECT')
  AND NOT has_column_privilege('anon', 'public.parent_invitations', 'code_hash', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.parent_invitations', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.parent_invitations', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.parent_invitations', 'DELETE'),
  'authenticated/anon cannot read parent_invitations.code_hash or write parent_invitations directly'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.school_registration_codes', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.parent_invitations', 'SELECT'),
  'anon has no table privileges on family code tables'
);

SELECT ok(
  has_function_privilege('authenticated', 'public.issue_parent_invitation(uuid, text, int)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.issue_parent_invitation(uuid, text, int)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'public.issue_parent_invitation(uuid, text, int)', 'EXECUTE'),
  'issue_parent_invitation is callable by authenticated only'
);

SELECT ok(
  has_function_privilege('service_role', 'public.consume_parent_invitation(text, text, uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.consume_parent_invitation(text, text, uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.consume_parent_invitation(text, text, uuid, text)', 'EXECUTE'),
  'consume_parent_invitation is callable by service_role only'
);

-- ── 2. School code management & tenant isolation ────────────────────────────

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001901', 'role', 'admin')::text, true);

SELECT is(
  (SELECT code FROM public.upsert_school_registration_code('00000000-0000-4000-8000-000000001801'::uuid, 'ceip-sol-26', true)),
  'CEIP-SOL-26',
  'admin configures normalized uppercase school code'
);

SELECT throws_ok(
  $$SELECT public.upsert_school_registration_code('00000000-0000-4000-8000-000000001802'::uuid, 'CEIP-SOL-26', true)$$,
  '23505',
  NULL,
  'duplicate school code across schools is rejected'
);

SELECT throws_ok(
  $$SELECT public.upsert_school_registration_code('00000000-0000-4000-8000-000000001802'::uuid, 'AB', true)$$,
  '22023',
  NULL,
  'too-short school code is rejected'
);

SELECT ok(
  (SELECT code FROM public.upsert_school_registration_code('00000000-0000-4000-8000-000000001802'::uuid, NULL, true)) ~ '^[A-Z0-9]+-[0-9]{2}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$',
  'auto-generated school code follows legible prefix-YY-CODE format'
);

-- Supervisor A can access School A code, denied on School B
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001903', 'role', 'supervisor')::text, true);

SELECT is(
  (SELECT code FROM public.get_school_registration_code('00000000-0000-4000-8000-000000001801'::uuid)),
  'CEIP-SOL-26',
  'supervisor A can read own school code'
);

SELECT throws_ok(
  $$SELECT public.get_school_registration_code('00000000-0000-4000-8000-000000001802'::uuid)$$,
  '42501',
  NULL,
  'supervisor A cannot read school B code via RPC'
);

SELECT throws_ok(
  $$SELECT public.upsert_school_registration_code('00000000-0000-4000-8000-000000001802'::uuid, 'HACK-B-26', true)$$,
  '42501',
  NULL,
  'supervisor A cannot modify school B code via RPC'
);

SELECT is(
  (SELECT count(*)::int FROM public.school_registration_codes),
  1,
  'direct SELECT on school_registration_codes for supervisor A returns only School A'
);

UPDATE public.school_registration_codes
   SET code = 'HACK-B'
 WHERE school_id = '00000000-0000-4000-8000-000000001802'::uuid;

SELECT throws_ok(
  $$INSERT INTO public.school_registration_codes (school_id, code) VALUES ('00000000-0000-4000-8000-000000001802'::uuid, 'HACK-B-99')$$,
  '42501',
  NULL,
  'supervisor A cannot insert school B code directly via RLS'
);

SET LOCAL ROLE postgres;
SELECT isnt(
  (SELECT code FROM public.school_registration_codes WHERE school_id = '00000000-0000-4000-8000-000000001802'::uuid),
  'HACK-B',
  'supervisor A direct UPDATE did not modify school B registration code'
);
SET LOCAL ROLE authenticated;

-- Non-authorized roles denied on school_registration_codes
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001905', 'role', 'monitor')::text, true);
SELECT is((SELECT count(*)::int FROM public.school_registration_codes), 0, 'monitor sees 0 school_registration_codes');
SELECT throws_ok($$SELECT public.get_school_registration_code('00000000-0000-4000-8000-000000001801'::uuid)$$, '42501', NULL, 'monitor denied on get_school_registration_code');

SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001906', 'role', 'worker')::text, true);
SELECT is((SELECT count(*)::int FROM public.school_registration_codes), 0, 'worker sees 0 school_registration_codes');
SELECT throws_ok($$SELECT public.get_school_registration_code('00000000-0000-4000-8000-000000001801'::uuid)$$, '42501', NULL, 'worker denied on get_school_registration_code');

SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001907', 'role', 'parent')::text, true);
SELECT is((SELECT count(*)::int FROM public.school_registration_codes), 0, 'parent sees 0 school_registration_codes');
SELECT throws_ok($$SELECT public.get_school_registration_code('00000000-0000-4000-8000-000000001801'::uuid)$$, '42501', NULL, 'parent denied on get_school_registration_code');

SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001902', 'role', 'admin')::text, true);
SELECT is((SELECT count(*)::int FROM public.school_registration_codes), 0, 'inactive admin sees 0 school_registration_codes');
SELECT throws_ok($$SELECT public.get_school_registration_code('00000000-0000-4000-8000-000000001801'::uuid)$$, '42501', NULL, 'inactive admin denied on get_school_registration_code');

SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);
SELECT throws_ok($$SELECT * FROM public.school_registration_codes$$, '42501', NULL, 'anon denied on school_registration_codes');
SELECT throws_ok($$SELECT * FROM public.parent_invitations$$, '42501', NULL, 'anon denied on parent_invitations');
SELECT throws_ok($$SELECT public.issue_parent_invitation('00000000-0000-4000-8000-000000001821'::uuid, 'Tutor 1', 14)$$, '42501', NULL, 'anon denied on issue_parent_invitation');

-- ── 3. Personal invitations: CSPRNG, hash-only, reissuance, TTL, RLS ────────

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001903', 'role', 'supervisor')::text, true);

SELECT throws_ok(
  $$SELECT public.issue_parent_invitation('00000000-0000-4000-8000-000000001821'::uuid, 'Tutor 1', 6)$$,
  '22023',
  NULL,
  'TTL below 7 days is rejected'
);

SELECT throws_ok(
  $$SELECT public.issue_parent_invitation('00000000-0000-4000-8000-000000001821'::uuid, 'Tutor 1', 31)$$,
  '22023',
  NULL,
  'TTL above 30 days is rejected'
);

SELECT throws_ok(
  $$SELECT public.issue_parent_invitation('00000000-0000-4000-8000-000000001822'::uuid, 'Tutor 1', 14)$$,
  '42501',
  NULL,
  'supervisor A cannot issue invitation for child in school B'
);

CREATE TEMP TABLE tmp_issued (
  tag text PRIMARY KEY,
  id uuid,
  code text,
  expires_at timestamptz,
  invalidated_count int
);

INSERT INTO tmp_issued (tag, id, code, expires_at, invalidated_count)
SELECT 't1_first', id, code, expires_at, invalidated_count
  FROM public.issue_parent_invitation('00000000-0000-4000-8000-000000001821'::uuid, 'Tutor 1', 14);

INSERT INTO tmp_issued (tag, id, code, expires_at, invalidated_count)
SELECT 't2_first', id, code, expires_at, invalidated_count
  FROM public.issue_parent_invitation('00000000-0000-4000-8000-000000001821'::uuid, 'Tutor 2', 21);

SELECT ok(
  (SELECT code FROM tmp_issued WHERE tag = 't1_first') ~ '^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$',
  'personal invitation code is 10 unambiguous uppercase chars (no 0/O/1/I/L)'
);

SELECT isnt(
  (SELECT code FROM tmp_issued WHERE tag = 't1_first'),
  (SELECT code FROM tmp_issued WHERE tag = 't2_first'),
  'independent invitations for Tutor 1 and Tutor 2 produce distinct codes'
);

-- Reissuing Tutor 1 invalidates t1_first and keeps Tutor 2 pending
INSERT INTO tmp_issued (tag, id, code, expires_at, invalidated_count)
SELECT 't1_reissued', id, code, expires_at, invalidated_count
  FROM public.issue_parent_invitation('00000000-0000-4000-8000-000000001821'::uuid, 'Tutor 1', 14);

SELECT is(
  (SELECT invalidated_count FROM tmp_issued WHERE tag = 't1_reissued'),
  1,
  'reissuing Tutor 1 reports 1 invalidated prior pending invitation'
);

SELECT is(
  (SELECT status FROM public.parent_invitations WHERE id = (SELECT id FROM tmp_issued WHERE tag = 't1_first')),
  'revoked',
  'prior pending Tutor 1 invitation becomes revoked upon reissuance'
);

SELECT is(
  (SELECT status FROM public.parent_invitations WHERE id = (SELECT id FROM tmp_issued WHERE tag = 't2_first')),
  'pending',
  'Tutor 2 invitation remains pending when Tutor 1 is reissued'
);

-- Verify hash-only storage as postgres
SET LOCAL ROLE postgres;
SELECT is(
  (SELECT code_hash FROM public.parent_invitations WHERE id = (SELECT id FROM tmp_issued WHERE tag = 't1_reissued')),
  encode(extensions.digest(upper((SELECT code FROM tmp_issued WHERE tag = 't1_reissued')), 'sha256'), 'hex'),
  'parent_invitations persists sha256(upper(code)) in code_hash'
);

-- Cross-school supervisor B & unauthorized roles cannot view Child A1 invitations
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001904', 'role', 'supervisor')::text, true);
SELECT is(
  (SELECT count(*)::int FROM public.parent_invitations WHERE child_id = '00000000-0000-4000-8000-000000001821'::uuid),
  0,
  'supervisor B sees 0 parent_invitations for school A'
);
SELECT throws_ok(
  $$SELECT public.get_child_family_access('00000000-0000-4000-8000-000000001821'::uuid)$$,
  '42501',
  NULL,
  'supervisor B denied on get_child_family_access for school A child'
);

SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001905', 'role', 'monitor')::text, true);
SELECT throws_ok($$SELECT public.get_child_family_access('00000000-0000-4000-8000-000000001821'::uuid)$$, '42501', NULL, 'monitor denied on get_child_family_access');

SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001907', 'role', 'parent')::text, true);
SELECT throws_ok($$SELECT public.get_child_family_access('00000000-0000-4000-8000-000000001821'::uuid)$$, '42501', NULL, 'parent denied on get_child_family_access');

-- ── 4. Revocation, expiry & atomic consumption via service_role ──────────────

-- Supervisor A revokes Tutor 2 invitation directly
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001903', 'role', 'supervisor')::text, true);
SELECT is(
  (SELECT status FROM public.revoke_parent_invitation((SELECT id FROM tmp_issued WHERE tag = 't2_first'))),
  'revoked',
  'supervisor A can revoke pending invitation'
);

-- Issue Tutor 3 and artificially expire it to verify expiry enforcement
INSERT INTO tmp_issued (tag, id, code, expires_at, invalidated_count)
SELECT 't3_expired', id, code, expires_at, invalidated_count
  FROM public.issue_parent_invitation('00000000-0000-4000-8000-000000001821'::uuid, 'Tutor 3', 7);

SET LOCAL ROLE postgres;
UPDATE public.parent_invitations
   SET created_at = now() - interval '10 days',
       expires_at = now() - interval '1 second'
 WHERE id = (SELECT id FROM tmp_issued WHERE tag = 't3_expired');

-- Supervisor A sees Tutor 3 as 'expired' dynamically
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001903', 'role', 'supervisor')::text, true);
SELECT is(
  (
    SELECT inv->>'status'
      FROM jsonb_array_elements(public.get_child_family_access('00000000-0000-4000-8000-000000001821'::uuid)->'invitations') inv
     WHERE inv->>'id' = (SELECT id::text FROM tmp_issued WHERE tag = 't3_expired')
  ),
  'expired',
  'past-due pending invitation is surfaced as expired'
);

-- Redeem checks as service_role
SET LOCAL ROLE service_role;

SELECT is(
  public.consume_parent_invitation('CEIP-SOL-26', (SELECT code FROM tmp_issued WHERE tag = 't1_first'), '00000000-0000-4000-8000-000000001907'::uuid, NULL) ->> 'ok',
  'false',
  'invalidated code from reissuance cannot be redeemed'
);

SELECT is(
  public.consume_parent_invitation('CEIP-SOL-26', (SELECT code FROM tmp_issued WHERE tag = 't2_first'), '00000000-0000-4000-8000-000000001907'::uuid, NULL) ->> 'ok',
  'false',
  'revoked invitation code cannot be redeemed'
);

SELECT is(
  public.consume_parent_invitation('CEIP-SOL-26', (SELECT code FROM tmp_issued WHERE tag = 't3_expired'), '00000000-0000-4000-8000-000000001907'::uuid, NULL) ->> 'ok',
  'false',
  'expired invitation code cannot be redeemed'
);

SELECT is(
  public.consume_parent_invitation('WRONG-SCHOOL', (SELECT code FROM tmp_issued WHERE tag = 't1_reissued'), '00000000-0000-4000-8000-000000001907'::uuid, NULL) ->> 'ok',
  'false',
  'personal code cannot be redeemed with wrong school code'
);

-- Pause school code and verify redemption is blocked until reactivated
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001903', 'role', 'supervisor')::text, true);
SELECT is(
  (SELECT active FROM public.set_school_registration_code_active('00000000-0000-4000-8000-000000001801'::uuid, false)),
  false,
  'supervisor A can pause school code'
);

SET LOCAL ROLE service_role;
SELECT is(
  public.consume_parent_invitation('CEIP-SOL-26', (SELECT code FROM tmp_issued WHERE tag = 't1_reissued'), '00000000-0000-4000-8000-000000001907'::uuid, NULL) ->> 'ok',
  'false',
  'paused school code blocks personal code redemption'
);

-- Reactivate and redeem t1_reissued successfully
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001903', 'role', 'supervisor')::text, true);
SELECT is(
  (SELECT active FROM public.set_school_registration_code_active('00000000-0000-4000-8000-000000001801'::uuid, true)),
  true,
  'supervisor A can reactivate school code'
);

SET LOCAL ROLE service_role;
SELECT is(
  public.consume_parent_invitation('ceip-sol-26', (SELECT code FROM tmp_issued WHERE tag = 't1_reissued'), '00000000-0000-4000-8000-000000001907'::uuid, NULL) ->> 'ok',
  'true',
  'valid school code + valid personal code succeeds atomically'
);

SELECT is(
  public.consume_parent_invitation('CEIP-SOL-26', (SELECT code FROM tmp_issued WHERE tag = 't1_reissued'), '00000000-0000-4000-8000-000000001908'::uuid, NULL) ->> 'ok',
  'false',
  'consumed personal code is strictly single-use'
);

-- Parent 1907 now has RLS access to Child 1821 and NOT Child 1822
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001907', 'role', 'parent')::text, true);

SELECT is(
  (SELECT count(*)::int FROM public.children WHERE id = '00000000-0000-4000-8000-000000001821'::uuid),
  1,
  'redeeming parent gains RLS access to linked child'
);

SELECT is(
  (SELECT count(*)::int FROM public.children WHERE id = '00000000-0000-4000-8000-000000001822'::uuid),
  0,
  'redeeming parent cannot access child from another school'
);

-- Supervisor A sees linked email in both invitation history and linked_parents
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001903', 'role', 'supervisor')::text, true);

SELECT is(
  (
    SELECT inv->>'consumed_by_email'
      FROM jsonb_array_elements(public.get_child_family_access('00000000-0000-4000-8000-000000001821'::uuid)->'invitations') inv
     WHERE inv->>'id' = (SELECT id::text FROM tmp_issued WHERE tag = 't1_reissued')
  ),
  'madre.nueva@test.local',
  'supervisor A sees which email redeemed the personal code'
);

SELECT is(
  (
    SELECT lp->>'email'
      FROM jsonb_array_elements(public.get_child_family_access('00000000-0000-4000-8000-000000001821'::uuid)->'linked_parents') lp
     WHERE lp->>'parent_id' = '00000000-0000-4000-8000-000000001907'
  ),
  'madre.nueva@test.local',
  'supervisor A sees active linked parent email'
);

-- Cross-school supervisor B cannot revoke School A parent link
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001904', 'role', 'supervisor')::text, true);
SELECT throws_ok(
  $$SELECT public.revoke_parent_child_link('00000000-0000-4000-8000-000000001821'::uuid, '00000000-0000-4000-8000-000000001907'::uuid)$$,
  '42501',
  NULL,
  'supervisor B cannot revoke parent link in school A'
);

-- Parent cannot revoke or tamper via RPC
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001907', 'role', 'parent')::text, true);
SELECT throws_ok(
  $$SELECT public.revoke_parent_child_link('00000000-0000-4000-8000-000000001821'::uuid, '00000000-0000-4000-8000-000000001907'::uuid)$$,
  '42501',
  NULL,
  'parent cannot call revoke_parent_child_link'
);

-- Supervisor A revokes active parent-child link -> immediate block
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001903', 'role', 'supervisor')::text, true);
SELECT lives_ok(
  $$SELECT public.revoke_parent_child_link('00000000-0000-4000-8000-000000001821'::uuid, '00000000-0000-4000-8000-000000001907'::uuid)$$,
  'supervisor A revokes active parent-child link'
);

SELECT ok(
  (
    SELECT (inv->>'link_revoked_at') IS NOT NULL
      FROM jsonb_array_elements(public.get_child_family_access('00000000-0000-4000-8000-000000001821'::uuid)->'invitations') inv
     WHERE inv->>'id' = (SELECT id::text FROM tmp_issued WHERE tag = 't1_reissued')
  ),
  'revoking active link records link_revoked_at on the redeemed invitation'
);

SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-000000001907', 'role', 'parent')::text, true);
SELECT is(
  (SELECT count(*)::int FROM public.children WHERE id = '00000000-0000-4000-8000-000000001821'::uuid),
  0,
  'revoked parent loses RLS access to child immediately'
);

SELECT finish();

ROLLBACK;
