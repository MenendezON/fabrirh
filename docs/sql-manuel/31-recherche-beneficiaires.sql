-- Recherche limitée aux noms des salariés en poste. Aucun accès direct aux fiches.
begin;
create or replace function public.travel_employee_names(term text)
returns setof text language plpgsql stable security definer set search_path='' as $$
declare q text := lower(regexp_replace(trim(term),'[[:space:]]+',' ','g'));
begin
 if public.mfa_ok() is not true or not exists (
   select from demandes.people p where p.id=auth.uid() and (
     exists(select from public.v_employee_current e where e.employee_id=p.employee_id
            and e.is_active and e.archived_at is null)
     or exists(select from public.get_my_permissions() g
               where g.resource='employees' and g.action='view' and g.scope='all')
   )
 ) then raise insufficient_privilege; end if;
 if q is null or length(q) not between 2 and 100 or q !~ '[[:alnum:]].*[[:alnum:]]' then return; end if;
 return query
 select distinct trim(concat_ws(' ',e.first_names,e.last_name)) as full_name
 from public.v_employee_current e
 where e.is_active and e.archived_at is null and (
   strpos(lower(concat_ws(' ',e.first_names,e.last_name)),q)>0 or
   strpos(lower(concat_ws(' ',e.last_name,e.first_names)),q)>0 or
   lower(e.matricule)=q)
 order by full_name limit 8;
end $$;
revoke all on function public.travel_employee_names(text) from public,anon;
grant execute on function public.travel_employee_names(text) to authenticated;
commit;
