-- Après les deux scripts 18 et les deux scripts 19. Aucune réaffectation implicite.
begin;
create or replace function hcm.check_reference() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare previous jsonb;
begin
 if new.state='archived' then return new; end if;
 select body into previous from hcm.latest where id=new.id;
 if new.kind='position' then
   if not exists(select from job_titles where id::text=new.body->>'job' and archived_at is null)
    then raise exception 'Poste de référence obligatoire'; end if;
   if previous->>'job' is not null and previous->>'job' is distinct from new.body->>'job'
      and exists(select from hcm.latest where kind='placement' and state='active' and body->>'position'=new.id::text)
    then raise exception 'Poste déjà occupé'; end if;
 elsif new.kind='placement' then
   if not exists(select from v_employee_current e join hcm.latest p
       on p.id::text=new.body->>'position' and p.kind='position' and p.state='active'
       join job_titles j on j.id=e.job_title_id and j.archived_at is null
       where e.employee_id=new.employee and e.is_active and e.archived_at is null
       and e.assignment_id::text=new.body->>'assignment' and e.job_title_id::text=p.body->>'job')
    then raise exception 'Affectation absente ou modifiée'; end if;
 elsif new.kind in ('contract','amendment') and new.state in ('pending','approved','signed') then
   if not exists(select from contracts where id::text=new.body->>'contract'
     and employee_id=new.employee and archived_at is null)
    then raise exception 'Contrat de référence indisponible'; end if;
 elsif new.kind='social' then
   -- Les pièces historiques restent dans les anciennes versions, sans seconde saisie.
   new.body:=new.body-'identity';
 end if;
 return new;
end $$;
revoke all on function hcm.check_reference() from public,anon,authenticated;
drop trigger if exists check_reference on hcm.versions;
create trigger check_reference before insert on hcm.versions for each row execute function hcm.check_reference();

-- Le service de lecture ne renvoie que les données du volet ouvert.
create or replace function public.fiche_records(area text, employee_key uuid default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare kinds text[]; result jsonb;
begin
 if not (hcm.allowed() and hcm.full_access('employees','view') and hcm.full_access('employees','edit'))
 then raise insufficient_privilege; end if;
 if area='pending' and employee_key is null and hcm.full_access('contracts','view') and hcm.full_access('contracts','edit') then
   select jsonb_agg(jsonb_build_object('employee',x.employee,'name',concat_ws(' ',e.matricule,e.first_names,e.last_name),
     'kind',x.kind,'title',x.body->>'name') order by x.at_time) into result
    from hcm.latest x join employees e on e.id=x.employee and e.archived_at is null
    join contracts c on c.id::text=x.body->>'contract' and c.employee_id=x.employee and c.archived_at is null
    where x.kind in ('contract','amendment') and x.state='pending' and x.actor<>auth.uid() and x.employee is distinct from my_employee_id();
   return coalesce(result,'[]');
 end if;
 if area='staff' and employee_key is null and hcm.full_access('assignments','view') then
   select jsonb_agg(jsonb_build_object('employee',x.employee,'position',x.body->>'position',
     'matched',coalesce(a.assignment_id::text=x.body->>'assignment' and a.job_title_id::text=p.body->>'job' and j.id is not null,false))) into result
   from hcm.latest x join v_employee_current a on a.employee_id=x.employee and a.is_active and a.archived_at is null
   left join hcm.latest p on p.id::text=x.body->>'position' and p.kind='position' and p.state='active'
   left join job_titles j on j.id=a.job_title_id and j.archived_at is null
   where x.kind='placement' and x.state='active';
   return coalesce(result,'[]');
 end if;
 if area='history' and employee_key is not null and hcm.full_access('audit','view') then
   select jsonb_agg((to_jsonb(v)-'body') || jsonb_build_object('body',jsonb_build_object('name',v.body->>'name'))
     order by v.at_time desc) into result
   from hcm.versions v where v.employee=employee_key and hcm.full_access(hcm.resource(v.kind),'view');
   return coalesce(result,'[]');
 end if;
 kinds:=case area
  when 'family' then array['contact','dependent']
  when 'administration' then array['social','expat']
  when 'bank' then array['bank']
  when 'contracts' then array['contract','amendment','clause']
  when 'documents' then array['share','policy']
  when 'assignment' then array['placement','scenario','delegation','position','cost']
  when 'organisation' then array['group','company','cost','position']
  when 'templates' then array['clause','rule']
  when 'requirements' then array['policy']
  when 'reports' then array['measure','report'] end;
 if kinds is null or (area in ('family','administration','bank','contracts','documents','assignment'))<>(employee_key is not null)
 then raise insufficient_privilege; end if;
 select jsonb_agg(item) into result from jsonb_array_elements(
  public.hcm_action('list',jsonb_build_object('employee',employee_key))) item
  where item->>'kind'=any(kinds);
 return coalesce(result,'[]');
end $$;
revoke all on function public.fiche_records(text,uuid) from public,anon;
grant execute on function public.fiche_records(text,uuid) to authenticated;

-- Ne pas créer de sortie concurrente pendant une procédure active.
-- Le salarié est verrouillé comme dans departure_action et apply_departures.
create or replace function hcm.guard_departure() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null then return new; end if;
 perform 1 from employees where id=new.employee_id for update;
 if exists(select from hcm.departures where employee=new.employee_id and stage in ('proposed','approved','blocked'))
 or exists(select from hcm.departures where exit_id=old.id and stage in ('effective','archived'))
 then raise exception 'Sortie gérée par la procédure de départ'; end if;
 return new;
end $$;
revoke all on function hcm.guard_departure() from public,anon,authenticated;
drop trigger if exists guard_departure on public.exits;
create trigger guard_departure before insert or update on public.exits for each row execute function hcm.guard_departure();
commit;
