-- Après 19-departs sur main. Les scripts 20 à 24 relèvent de dev.
begin;
set local lock_timeout='5s';
-- Conserver les restrictions de colonnes sur exits. La vue publique parcourt
-- les lignes sous RLS. Seule la lecture des champs masqués est privilégiée.
create schema if not exists rh_private;
revoke all on schema rh_private from public,anon,authenticated;
grant usage on schema rh_private to authenticated;
create or replace function rh_private.exit_fields(exit_key uuid)
returns table(reason_id uuid,reason_name text,is_confidential boolean,notes text)
language sql stable security definer set search_path=pg_catalog as $$
 select case when allowed then x.reason_id end,
   case when allowed then r.name else 'Motif confidentiel' end,
   r.is_confidential,case when allowed then x.notes end
 from public.exits x join public.exit_reasons r on r.id=x.reason_id
 cross join lateral (select not r.is_confidential or
   public.has_permission_on('sensitive_data','view',x.employee_id) as allowed) rights
 where x.id=exit_key and public.has_permission_on('employees','view',x.employee_id)
$$;
revoke all on function rh_private.exit_fields(uuid) from public,anon,authenticated;
grant execute on function rh_private.exit_fields(uuid) to authenticated;
create or replace view public.v_exit_details with (security_invoker=true) as
 select x.id,x.employee_id,x.exit_date,x.archived_at,x.created_at,
 f.reason_id,f.reason_name,f.is_confidential,f.notes
 from public.exits x cross join lateral rh_private.exit_fields(x.id) f;
revoke all on public.v_exit_details from public,anon;
grant select on public.v_exit_details to authenticated;

alter function public.probation_end(date,integer,boolean) set search_path=pg_catalog;
alter function hcm.resource(text) set search_path=pg_catalog;
revoke execute on function public.normalize_employee() from public,anon,authenticated;
-- Fonction événementielle installée par certaines instances Supabase.
do $$
begin
 if exists(select from pg_proc where oid=to_regprocedure('public.rls_auto_enable()')
    and prorettype='event_trigger'::regtype and pg_has_role(proowner,'USAGE')) then
  revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
 end if;
end $$;

-- Calculer l'identité une fois par requête, sans modifier les périmètres.
alter policy "Lecture matrice" ON public.roles USING (public.has_any_role((select auth.uid())));
alter policy "Lecture matrice" ON public.permissions USING (public.has_any_role((select auth.uid())));
alter policy "Lecture matrice" ON public.role_permissions USING (public.has_any_role((select auth.uid())));
alter policy "Voir rôles" ON public.user_roles USING (user_id = (select auth.uid()) OR public.has_permission('users', 'view'));
alter policy "Voir périmètres" ON public.user_scopes USING (user_id = (select auth.uid()) OR public.has_permission('users', 'view'));
alter policy "Voir profils" ON public.profiles USING (id = (select auth.uid()) OR public.has_permission('users', 'view'));
alter policy "Modifier profils" ON public.profiles USING (id = (select auth.uid()) OR public.has_permission('users', 'edit'))
  WITH CHECK (id = (select auth.uid()) OR public.has_permission('users', 'edit'));
alter policy "Voir paramètres" ON public.settings USING (public.has_any_role((select auth.uid())));
alter policy "Tracer accès document" ON public.document_access_log WITH CHECK (user_id = (select auth.uid()) AND EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_id));
alter policy "Mes notifications" ON public.notifications USING (user_id = (select auth.uid()));
alter policy "Lire mes notifications" ON public.notifications USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
commit;
