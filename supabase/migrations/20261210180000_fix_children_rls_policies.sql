-- Fix RLS policies on public.children (and public.child_allergens) to
-- authorize active admins and assigned supervisors via public.users and
-- public.school_supervisor_assignments rather than raw JWT role claims
-- (`auth.jwt() ->> 'role'`, which defaults to 'authenticated') or legacy
-- `users.school_id` (absent on the live table).
--
-- Leaves shared worker/family SELECT policies untouched.

CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.current_user_can_manage_child_class(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.current_user_active()
     AND (
       public.current_user_role() = 'admin'
       OR (
         public.current_user_role() = 'supervisor'
         AND EXISTS (
           SELECT 1
             FROM public.classes c
             JOIN public.school_supervisor_assignments a ON a.school_id = c.school_id
            WHERE c.id = p_class_id
              AND a.supervisor_id = public.current_user_id()
         )
       )
     );
$$;

CREATE OR REPLACE FUNCTION private.current_user_can_manage_child(p_child_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.current_user_active()
     AND (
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
     );
$$;

REVOKE ALL ON FUNCTION private.current_user_can_manage_child_class(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_user_can_manage_child(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_user_can_manage_child_class(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_user_can_manage_child(uuid) TO authenticated;

-- ── children ────────────────────────────────────────────────────────────────

ALTER TABLE public.children ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.children FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.children TO authenticated;

DROP POLICY IF EXISTS "Admins access all children" ON public.children;
DROP POLICY IF EXISTS "admins can insert children" ON public.children;
DROP POLICY IF EXISTS "admins can update children" ON public.children;
DROP POLICY IF EXISTS "admins can delete children" ON public.children;
DROP POLICY IF EXISTS children_admin_insert ON public.children;
DROP POLICY IF EXISTS children_admin_update ON public.children;
DROP POLICY IF EXISTS children_admin_delete ON public.children;
DROP POLICY IF EXISTS children_insert ON public.children;
DROP POLICY IF EXISTS children_update ON public.children;
DROP POLICY IF EXISTS children_delete ON public.children;
DROP POLICY IF EXISTS children_admin_supervisor_select ON public.children;

-- Ensure active admins and assigned supervisors can read back rows on
-- INSERT/UPDATE ... RETURNING without dropping shared worker/family SELECT policies.
CREATE POLICY children_admin_supervisor_select ON public.children
  FOR SELECT TO authenticated
  USING (private.current_user_can_manage_child_class(class_id));

CREATE POLICY children_insert ON public.children
  FOR INSERT TO authenticated
  WITH CHECK (private.current_user_can_manage_child_class(class_id));

CREATE POLICY children_update ON public.children
  FOR UPDATE TO authenticated
  USING (private.current_user_can_manage_child_class(class_id))
  WITH CHECK (private.current_user_can_manage_child_class(class_id));

CREATE POLICY children_delete ON public.children
  FOR DELETE TO authenticated
  USING (public.current_user_active() AND public.current_user_role() = 'admin');

-- ── child_allergens ─────────────────────────────────────────────────────────

ALTER TABLE public.child_allergens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.child_allergens FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.child_allergens TO authenticated;

DROP POLICY IF EXISTS "Enable delete for authenticated users only" ON public.child_allergens;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.child_allergens;
DROP POLICY IF EXISTS "Enable update for authenticated users only" ON public.child_allergens;
DROP POLICY IF EXISTS child_allergens_admin_insert ON public.child_allergens;
DROP POLICY IF EXISTS child_allergens_admin_update ON public.child_allergens;
DROP POLICY IF EXISTS child_allergens_admin_delete ON public.child_allergens;
DROP POLICY IF EXISTS child_allergens_insert ON public.child_allergens;
DROP POLICY IF EXISTS child_allergens_update ON public.child_allergens;
DROP POLICY IF EXISTS child_allergens_delete ON public.child_allergens;
DROP POLICY IF EXISTS child_allergens_admin_supervisor_select ON public.child_allergens;

CREATE POLICY child_allergens_admin_supervisor_select ON public.child_allergens
  FOR SELECT TO authenticated
  USING (private.current_user_can_manage_child(child_id));

CREATE POLICY child_allergens_insert ON public.child_allergens
  FOR INSERT TO authenticated
  WITH CHECK (private.current_user_can_manage_child(child_id));

CREATE POLICY child_allergens_update ON public.child_allergens
  FOR UPDATE TO authenticated
  USING (private.current_user_can_manage_child(child_id))
  WITH CHECK (private.current_user_can_manage_child(child_id));

CREATE POLICY child_allergens_delete ON public.child_allergens
  FOR DELETE TO authenticated
  USING (private.current_user_can_manage_child(child_id));
