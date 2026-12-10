-- Fix RLS write policies on public.schools to authorize active admins and
-- assigned supervisors via public.users / school_supervisor_assignments rather
-- than raw JWT role claims (`auth.jwt() ->> 'role'`, which defaults to
-- 'authenticated') or legacy `users.school_id` (absent on the live table).

ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.schools FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.schools TO authenticated;

DROP POLICY IF EXISTS "schools_admin_insert" ON public.schools;
DROP POLICY IF EXISTS schools_insert ON public.schools;
CREATE POLICY schools_insert ON public.schools
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_active()
    AND public.current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "schools_admin_update" ON public.schools;
DROP POLICY IF EXISTS schools_update ON public.schools;
CREATE POLICY schools_update ON public.schools
  FOR UPDATE TO authenticated
  USING (
    public.current_user_active()
    AND (
      public.current_user_role() = 'admin'
      OR (
        public.current_user_role() = 'supervisor'
        AND EXISTS (
          SELECT 1
            FROM public.school_supervisor_assignments a
           WHERE a.school_id = schools.id
             AND a.supervisor_id = public.current_user_id()
        )
      )
    )
  )
  WITH CHECK (
    public.current_user_active()
    AND (
      public.current_user_role() = 'admin'
      OR (
        public.current_user_role() = 'supervisor'
        AND EXISTS (
          SELECT 1
            FROM public.school_supervisor_assignments a
           WHERE a.school_id = schools.id
             AND a.supervisor_id = public.current_user_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS "schools_admin_delete" ON public.schools;
DROP POLICY IF EXISTS schools_delete ON public.schools;
CREATE POLICY schools_delete ON public.schools
  FOR DELETE TO authenticated
  USING (
    public.current_user_active()
    AND public.current_user_role() = 'admin'
  );
