-- Backfill admin RPCs required by llumitaula-admin (`set_child_allergens`,
-- `delete_monitor`) that were originally introduced in `20261125160000`,
-- without relying on `public.users.school_id` or overwriting live multi-tenant
-- policies owned by the shared worker/family schema.

CREATE OR REPLACE FUNCTION public.set_child_allergens(
  p_child_id uuid,
  p_allergen_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF p_child_id IS NULL THEN
    RAISE EXCEPTION 'set_child_allergens requires a child id'
      USING ERRCODE = '22023';
  END IF;

  IF NOT public.current_user_active()
     OR NOT (
       (
         public.current_user_role() = 'admin'
         AND EXISTS (SELECT 1 FROM public.children ch WHERE ch.id = p_child_id)
       )
       OR (
         public.current_user_role() = 'supervisor'
         AND EXISTS (
           SELECT 1
             FROM public.children ch
             JOIN public.classes cl ON cl.id = ch.class_id
             JOIN public.school_supervisor_assignments a ON a.school_id = cl.school_id
            WHERE ch.id = p_child_id
              AND a.supervisor_id = public.current_user_id()
         )
       )
     ) THEN
    RAISE EXCEPTION 'Child not found or not accessible'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.child_allergens
   WHERE child_id = p_child_id;

  IF p_allergen_ids IS NOT NULL AND cardinality(p_allergen_ids) > 0 THEN
    INSERT INTO public.child_allergens (child_id, allergen_id)
    SELECT DISTINCT p_child_id, a.allergen_id
      FROM unnest(p_allergen_ids) AS a(allergen_id);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_child_allergens(uuid, uuid[]) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.set_child_allergens(uuid, uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_monitor(p_monitor_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  IF NOT public.current_user_active()
     OR public.current_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Solo los administradores pueden eliminar monitores'
      USING ERRCODE = '42501';
  END IF;

  SELECT m.user_id
    INTO v_user_id
    FROM public.monitors m
   WHERE m.id = p_monitor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Monitor no encontrado'
      USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.monitors_schools WHERE monitor_id = p_monitor_id;
  DELETE FROM public.monitors WHERE id = p_monitor_id;

  IF v_user_id IS NOT NULL THEN
    UPDATE public.users
       SET active = false
     WHERE id = v_user_id;

    DELETE FROM auth.refresh_tokens WHERE user_id = v_user_id::text;
    DELETE FROM auth.sessions WHERE user_id = v_user_id;

    UPDATE auth.users
       SET banned_until = 'infinity'::timestamptz,
           encrypted_password = extensions.crypt(
             encode(extensions.gen_random_bytes(24), 'base64'),
             extensions.gen_salt('bf')
           ),
           updated_at = now()
     WHERE id = v_user_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_monitor(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.delete_monitor(uuid) TO authenticated;
