-- Issue #33: Family registration codes (school generic code + personal per-child
-- invitation codes), CSPRNG generation with hash-only storage, reissuance
-- invalidation, email redemption audit, and immediate revocation.

-- ── 1. Authorization & CSPRNG helpers ────────────────────────────────────────

CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.current_user_can_manage_school_codes(p_school_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.current_user_active()
     AND p_school_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.schools s WHERE s.id = p_school_id)
     AND (
       public.current_user_role() = 'admin'
       OR (
         public.current_user_role() = 'supervisor'
         AND EXISTS (
           SELECT 1
             FROM public.school_supervisor_assignments a
            WHERE a.school_id = p_school_id
              AND a.supervisor_id = public.current_user_id()
         )
       )
     );
$$;

REVOKE ALL ON FUNCTION private.current_user_can_manage_school_codes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_user_can_manage_school_codes(uuid) TO authenticated, service_role;

-- Generate an uppercase code of `p_length` unambiguous characters using
-- cryptographic randomness and rejection sampling (248 = 8 * 31) to prevent
-- modulo bias. Alphabet omits 0/O, 1/I, and L.
CREATE OR REPLACE FUNCTION private.generate_unambiguous_code(p_length int)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, extensions, pg_temp
AS $$
DECLARE
  v_alphabet CONSTANT text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_alphabet_len CONSTANT int := 31;
  v_rejection_limit CONSTANT int := 248;
  v_candidate text := '';
  v_bytes bytea;
  v_byte int;
  v_pos int;
BEGIN
  IF p_length IS NULL OR p_length < 1 OR p_length > 64 THEN
    RAISE EXCEPTION 'Invalid code length'
      USING ERRCODE = '22023';
  END IF;

  WHILE length(v_candidate) < p_length LOOP
    v_bytes := extensions.gen_random_bytes(16);
    FOR v_pos IN 0..15 LOOP
      EXIT WHEN length(v_candidate) >= p_length;
      v_byte := get_byte(v_bytes, v_pos);
      IF v_byte < v_rejection_limit THEN
        v_candidate := v_candidate || substr(v_alphabet, (v_byte % v_alphabet_len) + 1, 1);
      END IF;
    END LOOP;
  END LOOP;

  RETURN v_candidate;
END;
$$;

REVOKE ALL ON FUNCTION private.generate_unambiguous_code(int) FROM PUBLIC, anon, authenticated, service_role;

-- ── 2. School generic registration codes ─────────────────────────────────────

CREATE TABLE public.school_registration_codes (
  school_id uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
  code text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT school_registration_codes_code_format_chk CHECK (
    code = upper(code)
    AND char_length(code) BETWEEN 4 AND 32
    AND code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'
  )
);

CREATE UNIQUE INDEX school_registration_codes_code_upper_uq
  ON public.school_registration_codes (upper(code));

ALTER TABLE public.school_registration_codes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.school_registration_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.school_registration_codes TO authenticated;

CREATE POLICY school_registration_codes_select ON public.school_registration_codes
  FOR SELECT TO authenticated
  USING (private.current_user_can_manage_school_codes(school_id));

CREATE POLICY school_registration_codes_insert ON public.school_registration_codes
  FOR INSERT TO authenticated
  WITH CHECK (private.current_user_can_manage_school_codes(school_id));

CREATE POLICY school_registration_codes_update ON public.school_registration_codes
  FOR UPDATE TO authenticated
  USING (private.current_user_can_manage_school_codes(school_id))
  WITH CHECK (private.current_user_can_manage_school_codes(school_id));

CREATE POLICY school_registration_codes_delete ON public.school_registration_codes
  FOR DELETE TO authenticated
  USING (private.current_user_can_manage_school_codes(school_id));

-- ── 3. Personal parent invitations (hash-only storage) ────────────────────────

CREATE TABLE public.parent_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  child_id uuid NOT NULL REFERENCES public.children(id) ON DELETE CASCADE,
  slot_label text NOT NULL,
  code_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  consumed_at timestamptz,
  consumed_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  consumed_by_email text,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  link_revoked_at timestamptz,
  link_revoked_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT parent_invitations_slot_label_chk CHECK (
    char_length(btrim(slot_label)) BETWEEN 1 AND 40
  ),
  CONSTRAINT parent_invitations_code_hash_chk CHECK (
    code_hash ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT parent_invitations_status_chk CHECK (
    status IN ('pending', 'consumed', 'revoked', 'expired')
  ),
  CONSTRAINT parent_invitations_expiry_chk CHECK (
    expires_at > created_at
  ),
  CONSTRAINT parent_invitations_consumed_consistency_chk CHECK (
    (status = 'consumed' AND consumed_at IS NOT NULL AND consumed_by_user_id IS NOT NULL)
    OR (status <> 'consumed')
  )
);

CREATE UNIQUE INDEX parent_invitations_school_code_hash_uq
  ON public.parent_invitations (school_id, code_hash);

CREATE UNIQUE INDEX parent_invitations_one_pending_per_slot_uq
  ON public.parent_invitations (child_id, lower(btrim(slot_label)))
  WHERE status = 'pending';

CREATE INDEX parent_invitations_child_created_idx
  ON public.parent_invitations (child_id, created_at DESC);

CREATE INDEX parent_invitations_school_status_idx
  ON public.parent_invitations (school_id, status);

CREATE OR REPLACE FUNCTION private.enforce_parent_invitation_school_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.children ch
      JOIN public.classes cl ON cl.id = ch.class_id
     WHERE ch.id = NEW.child_id
       AND cl.school_id = NEW.school_id
  ) THEN
    RAISE EXCEPTION 'Child does not belong to school'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_parent_invitation_school_membership() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER parent_invitations_school_membership
  BEFORE INSERT OR UPDATE OF child_id, school_id ON public.parent_invitations
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_parent_invitation_school_membership();

ALTER TABLE public.parent_invitations ENABLE ROW LEVEL SECURITY;

-- Never grant direct SELECT on code_hash or direct INSERT/UPDATE/DELETE to
-- authenticated callers; mutations flow strictly through SECURITY DEFINER RPCs.
REVOKE ALL ON TABLE public.parent_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  school_id,
  child_id,
  slot_label,
  status,
  expires_at,
  created_at,
  created_by,
  consumed_at,
  consumed_by_user_id,
  consumed_by_email,
  revoked_at,
  revoked_by,
  link_revoked_at,
  link_revoked_by
) ON TABLE public.parent_invitations TO authenticated;

CREATE POLICY parent_invitations_select ON public.parent_invitations
  FOR SELECT TO authenticated
  USING (private.current_user_can_manage_school_codes(school_id));

CREATE POLICY parent_invitations_insert ON public.parent_invitations
  FOR INSERT TO authenticated
  WITH CHECK (false);

CREATE POLICY parent_invitations_update ON public.parent_invitations
  FOR UPDATE TO authenticated
  USING (false)
  WITH CHECK (false);

CREATE POLICY parent_invitations_delete ON public.parent_invitations
  FOR DELETE TO authenticated
  USING (false);

-- Allow scoped supervisors as well as admins to delete/revoke active
-- parent-child links for children belonging to their assigned schools.
DROP POLICY IF EXISTS parents_children_admin_delete ON public.parents_children;
DROP POLICY IF EXISTS parents_children_delete ON public.parents_children;
CREATE POLICY parents_children_delete ON public.parents_children
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
        FROM public.children ch
        JOIN public.classes cl ON cl.id = ch.class_id
       WHERE ch.id = parents_children.child_id
         AND private.current_user_can_manage_school_codes(cl.school_id)
    )
  );

-- ── 4. School code RPCs ──────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_school_registration_code(p_school_id uuid)
RETURNS TABLE (
  school_id uuid,
  code text,
  active boolean,
  created_at timestamptz,
  updated_at timestamptz,
  rotated_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.current_user_can_manage_school_codes(p_school_id) THEN
    RAISE EXCEPTION 'School not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT r.school_id, r.code, r.active, r.created_at, r.updated_at, r.rotated_at
    FROM public.school_registration_codes r
   WHERE r.school_id = p_school_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_school_registration_code(
  p_school_id uuid,
  p_code text DEFAULT NULL,
  p_active boolean DEFAULT true
)
RETURNS TABLE (
  school_id uuid,
  code text,
  active boolean,
  created_at timestamptz,
  updated_at timestamptz,
  rotated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $$
DECLARE
  v_school_name text;
  v_prefix text;
  v_code text;
  v_active boolean := COALESCE(p_active, true);
  v_existing_code text;
  v_now timestamptz := now();
  v_user_id uuid := public.current_user_id();
  v_attempts int := 0;
BEGIN
  IF NOT private.current_user_can_manage_school_codes(p_school_id) THEN
    RAISE EXCEPTION 'School not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  SELECT s.name INTO v_school_name
    FROM public.schools s
   WHERE s.id = p_school_id;

  IF p_code IS NOT NULL AND btrim(p_code) <> '' THEN
    v_code := upper(btrim(p_code));
    IF char_length(v_code) < 4 OR char_length(v_code) > 32
       OR v_code !~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' THEN
      RAISE EXCEPTION 'School code must be 4-32 characters using A-Z, 0-9, and single hyphens'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    -- Derive a short legible prefix from the school name, plus 2-digit year and
    -- 4 unambiguous random characters so auto-rotation stays readable & unique.
    v_prefix := regexp_replace(
      upper(translate(coalesce(v_school_name, ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN')),
      '[^A-Z0-9]+',
      '',
      'g'
    );
    v_prefix := left(coalesce(nullif(v_prefix, ''), 'CENTRO'), 8);

    LOOP
      v_attempts := v_attempts + 1;
      v_code := v_prefix || '-' || to_char(v_now, 'YY') || '-' || private.generate_unambiguous_code(4);
      EXIT WHEN NOT EXISTS (
        SELECT 1
          FROM public.school_registration_codes r
         WHERE upper(r.code) = upper(v_code)
           AND r.school_id <> p_school_id
      );
      IF v_attempts >= 10 THEN
        RAISE EXCEPTION 'Could not generate a unique school registration code'
          USING ERRCODE = '23505';
      END IF;
    END LOOP;
  END IF;

  SELECT r.code INTO v_existing_code
    FROM public.school_registration_codes r
   WHERE r.school_id = p_school_id;

  INSERT INTO public.school_registration_codes AS r (
    school_id, code, active, created_at, updated_at, rotated_at, updated_by
  ) VALUES (
    p_school_id, v_code, v_active, v_now, v_now, v_now, v_user_id
  )
  ON CONFLICT ON CONSTRAINT school_registration_codes_pkey DO UPDATE
    SET code = EXCLUDED.code,
        active = EXCLUDED.active,
        updated_at = v_now,
        rotated_at = CASE WHEN r.code IS DISTINCT FROM EXCLUDED.code THEN v_now ELSE r.rotated_at END,
        updated_by = v_user_id;

  RETURN QUERY
  SELECT r.school_id, r.code, r.active, r.created_at, r.updated_at, r.rotated_at
    FROM public.school_registration_codes r
   WHERE r.school_id = p_school_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_school_registration_code_active(
  p_school_id uuid,
  p_active boolean
)
RETURNS TABLE (
  school_id uuid,
  code text,
  active boolean,
  created_at timestamptz,
  updated_at timestamptz,
  rotated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.current_user_can_manage_school_codes(p_school_id) THEN
    RAISE EXCEPTION 'School not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  IF p_active IS NULL THEN
    RAISE EXCEPTION 'Active state is required'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.school_registration_codes r
     SET active = p_active,
         updated_at = now(),
         updated_by = public.current_user_id()
   WHERE r.school_id = p_school_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'School registration code has not been configured yet'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT r.school_id, r.code, r.active, r.created_at, r.updated_at, r.rotated_at
    FROM public.school_registration_codes r
   WHERE r.school_id = p_school_id;
END;
$$;

-- ── 5. Personal invitation & parent-link RPCs ────────────────────────────────

CREATE OR REPLACE FUNCTION public.issue_parent_invitation(
  p_child_id uuid,
  p_slot_label text DEFAULT 'Tutor 1',
  p_ttl_days int DEFAULT 14
)
RETURNS TABLE (
  id uuid,
  school_id uuid,
  child_id uuid,
  slot_label text,
  code text,
  status text,
  expires_at timestamptz,
  created_at timestamptz,
  invalidated_count int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $$
DECLARE
  v_school_id uuid;
  v_slot text := btrim(coalesce(p_slot_label, ''));
  v_now timestamptz := now();
  v_expires_at timestamptz;
  v_user_id uuid := public.current_user_id();
  v_plain_code text;
  v_code_hash text;
  v_invalidated int := 0;
  v_new_id uuid;
  v_attempts int := 0;
BEGIN
  SELECT cl.school_id INTO v_school_id
    FROM public.children ch
    JOIN public.classes cl ON cl.id = ch.class_id
   WHERE ch.id = p_child_id;

  IF v_school_id IS NULL OR NOT private.current_user_can_manage_school_codes(v_school_id) THEN
    RAISE EXCEPTION 'Child not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  IF char_length(v_slot) < 1 OR char_length(v_slot) > 40 THEN
    RAISE EXCEPTION 'Invitation label must be between 1 and 40 characters'
      USING ERRCODE = '22023';
  END IF;

  IF p_ttl_days IS NULL OR p_ttl_days < 7 OR p_ttl_days > 30 THEN
    RAISE EXCEPTION 'Expiration must be between 7 and 30 days'
      USING ERRCODE = '22023';
  END IF;

  v_expires_at := v_now + make_interval(days => p_ttl_days);

  -- Serialize concurrent issuance/reissuance for the same child slot.
  PERFORM pg_advisory_xact_lock(hashtext(p_child_id::text || ':' || lower(v_slot)));

  UPDATE public.parent_invitations i
     SET status = CASE WHEN i.expires_at <= v_now THEN 'expired' ELSE 'revoked' END,
         revoked_at = CASE WHEN i.expires_at <= v_now THEN i.revoked_at ELSE v_now END,
         revoked_by = CASE WHEN i.expires_at <= v_now THEN i.revoked_by ELSE v_user_id END
   WHERE i.child_id = p_child_id
     AND lower(btrim(i.slot_label)) = lower(v_slot)
     AND i.status = 'pending';

  GET DIAGNOSTICS v_invalidated = ROW_COUNT;

  LOOP
    v_attempts := v_attempts + 1;
    v_plain_code := private.generate_unambiguous_code(10);
    v_code_hash := encode(extensions.digest(upper(v_plain_code), 'sha256'), 'hex');
    EXIT WHEN NOT EXISTS (
      SELECT 1
        FROM public.parent_invitations i
       WHERE i.school_id = v_school_id
         AND i.code_hash = v_code_hash
    );
    IF v_attempts >= 10 THEN
      RAISE EXCEPTION 'Could not generate a unique invitation code'
        USING ERRCODE = '23505';
    END IF;
  END LOOP;

  INSERT INTO public.parent_invitations (
    school_id, child_id, slot_label, code_hash, status, expires_at, created_at, created_by
  ) VALUES (
    v_school_id, p_child_id, v_slot, v_code_hash, 'pending', v_expires_at, v_now, v_user_id
  )
  RETURNING parent_invitations.id INTO v_new_id;

  RETURN QUERY
  SELECT
    v_new_id,
    v_school_id,
    p_child_id,
    v_slot,
    v_plain_code,
    'pending'::text,
    v_expires_at,
    v_now,
    v_invalidated;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_parent_invitation(p_invitation_id uuid)
RETURNS TABLE (
  id uuid,
  status text,
  revoked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_school_id uuid;
  v_status text;
  v_expires_at timestamptz;
  v_now timestamptz := now();
  v_new_status text;
BEGIN
  SELECT i.school_id, i.status, i.expires_at
    INTO v_school_id, v_status, v_expires_at
    FROM public.parent_invitations i
   WHERE i.id = p_invitation_id;

  IF v_school_id IS NULL OR NOT private.current_user_can_manage_school_codes(v_school_id) THEN
    RAISE EXCEPTION 'Invitation not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  IF v_status = 'consumed' THEN
    RAISE EXCEPTION 'Consumed invitation cannot be revoked directly; revoke the parent-child link instead'
      USING ERRCODE = '22023';
  END IF;

  IF v_status = 'pending' THEN
    v_new_status := CASE WHEN v_expires_at <= v_now THEN 'expired' ELSE 'revoked' END;
    UPDATE public.parent_invitations i
       SET status = v_new_status,
           revoked_at = CASE WHEN v_new_status = 'revoked' THEN v_now ELSE i.revoked_at END,
           revoked_by = CASE WHEN v_new_status = 'revoked' THEN public.current_user_id() ELSE i.revoked_by END
     WHERE i.id = p_invitation_id;
  END IF;

  RETURN QUERY
  SELECT i.id, i.status, i.revoked_at
    FROM public.parent_invitations i
   WHERE i.id = p_invitation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_child_family_access(p_child_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_school_id uuid;
  v_now timestamptz := now();
  v_invitations jsonb;
  v_linked_parents jsonb;
BEGIN
  SELECT cl.school_id INTO v_school_id
    FROM public.children ch
    JOIN public.classes cl ON cl.id = ch.class_id
   WHERE ch.id = p_child_id;

  IF v_school_id IS NULL OR NOT private.current_user_can_manage_school_codes(v_school_id) THEN
    RAISE EXCEPTION 'Child not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', i.id,
      'school_id', i.school_id,
      'child_id', i.child_id,
      'slot_label', i.slot_label,
      'status', CASE WHEN i.status = 'pending' AND i.expires_at <= v_now THEN 'expired' ELSE i.status END,
      'expires_at', i.expires_at,
      'created_at', i.created_at,
      'consumed_at', i.consumed_at,
      'consumed_by_email', i.consumed_by_email,
      'revoked_at', i.revoked_at,
      'link_revoked_at', i.link_revoked_at
    ) ORDER BY i.created_at DESC, i.id DESC
  ), '[]'::jsonb)
    INTO v_invitations
    FROM public.parent_invitations i
   WHERE i.child_id = p_child_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'parent_id', pc.parent_id,
      'email', coalesce(inv.consumed_by_email, au.email),
      'full_name', u.full_name,
      'active', coalesce(u.active, true),
      'email_confirmed_at', au.email_confirmed_at,
      'invitation_slot_label', inv.slot_label,
      'linked_at', inv.consumed_at
    ) ORDER BY coalesce(inv.consumed_at, au.created_at) DESC NULLS LAST, pc.parent_id
  ), '[]'::jsonb)
    INTO v_linked_parents
    FROM public.parents_children pc
    LEFT JOIN public.users u ON u.id = pc.parent_id
    LEFT JOIN auth.users au ON au.id = pc.parent_id
    LEFT JOIN LATERAL (
      SELECT i.slot_label, i.consumed_at, i.consumed_by_email
        FROM public.parent_invitations i
       WHERE i.child_id = pc.child_id
         AND i.consumed_by_user_id = pc.parent_id
         AND i.status = 'consumed'
         AND i.link_revoked_at IS NULL
       ORDER BY i.consumed_at DESC
       LIMIT 1
    ) inv ON true
   WHERE pc.child_id = p_child_id;

  RETURN jsonb_build_object(
    'invitations', v_invitations,
    'linked_parents', v_linked_parents
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_school_children_family_summary(p_school_id uuid)
RETURNS TABLE (
  child_id uuid,
  linked_parents_count int,
  pending_invitations_count int,
  consumed_invitations_count int
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
BEGIN
  IF NOT private.current_user_can_manage_school_codes(p_school_id) THEN
    RAISE EXCEPTION 'School not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    ch.id AS child_id,
    coalesce((
      SELECT count(*)::int
        FROM public.parents_children pc
       WHERE pc.child_id = ch.id
    ), 0) AS linked_parents_count,
    coalesce((
      SELECT count(*)::int
        FROM public.parent_invitations i
       WHERE i.child_id = ch.id
         AND i.status = 'pending'
         AND i.expires_at > v_now
    ), 0) AS pending_invitations_count,
    coalesce((
      SELECT count(*)::int
        FROM public.parent_invitations i
       WHERE i.child_id = ch.id
         AND i.status = 'consumed'
    ), 0) AS consumed_invitations_count
    FROM public.children ch
    JOIN public.classes cl ON cl.id = ch.class_id
   WHERE cl.school_id = p_school_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_parent_child_link(
  p_child_id uuid,
  p_parent_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_school_id uuid;
  v_now timestamptz := now();
BEGIN
  SELECT cl.school_id INTO v_school_id
    FROM public.children ch
    JOIN public.classes cl ON cl.id = ch.class_id
   WHERE ch.id = p_child_id;

  IF v_school_id IS NULL OR NOT private.current_user_can_manage_school_codes(v_school_id) THEN
    RAISE EXCEPTION 'Child not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.parents_children pc
   WHERE pc.child_id = p_child_id
     AND pc.parent_id = p_parent_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent link not found'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.parent_invitations i
     SET link_revoked_at = v_now,
         link_revoked_by = public.current_user_id()
   WHERE i.child_id = p_child_id
     AND i.consumed_by_user_id = p_parent_id
     AND i.status = 'consumed'
     AND i.link_revoked_at IS NULL;
END;
$$;

-- Server-only atomic redemption RPC for llumitaula-family (Edge Function /
-- service_role only). Never callable by anon or authenticated clients directly.
CREATE OR REPLACE FUNCTION public.consume_parent_invitation(
  p_school_code text,
  p_personal_code text,
  p_parent_user_id uuid,
  p_parent_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $$
DECLARE
  v_school_code text := upper(btrim(coalesce(p_school_code, '')));
  v_personal_code text := upper(regexp_replace(btrim(coalesce(p_personal_code, '')), '[\s-]+', '', 'g'));
  v_code_hash text;
  v_school_id uuid;
  v_invitation_id uuid;
  v_child_id uuid;
  v_email text;
  v_now timestamptz := now();
BEGIN
  IF p_parent_user_id IS NULL
     OR v_school_code = ''
     OR v_personal_code = '' THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  SELECT lower(coalesce(nullif(btrim(p_parent_email), ''), au.email))
    INTO v_email
    FROM auth.users au
   WHERE au.id = p_parent_user_id;

  IF v_email IS NULL THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  SELECT r.school_id INTO v_school_id
    FROM public.school_registration_codes r
   WHERE upper(r.code) = v_school_code
     AND r.active = true;

  IF v_school_id IS NULL THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  v_code_hash := encode(extensions.digest(v_personal_code, 'sha256'), 'hex');

  UPDATE public.parent_invitations i
     SET status = 'consumed',
         consumed_at = v_now,
         consumed_by_user_id = p_parent_user_id,
         consumed_by_email = v_email
   WHERE i.school_id = v_school_id
     AND i.code_hash = v_code_hash
     AND i.status = 'pending'
     AND i.expires_at > v_now
  RETURNING i.id, i.child_id
    INTO v_invitation_id, v_child_id;

  IF v_invitation_id IS NULL THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  INSERT INTO public.parents_children (parent_id, child_id)
  VALUES (p_parent_user_id, v_child_id)
  ON CONFLICT (parent_id, child_id) DO NOTHING;

  RETURN jsonb_build_object(
    'ok', true,
    'invitation_id', v_invitation_id,
    'school_id', v_school_id,
    'child_id', v_child_id
  );
END;
$$;

-- ── 6. Function privileges ───────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.get_school_registration_code(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.upsert_school_registration_code(uuid, text, boolean) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.set_school_registration_code_active(uuid, boolean) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.issue_parent_invitation(uuid, text, int) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.revoke_parent_invitation(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_child_family_access(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_school_children_family_summary(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.revoke_parent_child_link(uuid, uuid) FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.get_school_registration_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_school_registration_code(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_school_registration_code_active(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.issue_parent_invitation(uuid, text, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_parent_invitation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_child_family_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_school_children_family_summary(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_parent_child_link(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.consume_parent_invitation(text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_parent_invitation(text, text, uuid, text) TO service_role;
