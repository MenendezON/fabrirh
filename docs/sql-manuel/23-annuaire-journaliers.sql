-- Référentiel des journaliers. NULL identifie les demandes antérieures à ce script.
begin;
alter table demandes.daily add column if not exists department_id uuid references public.org_units(id);
-- Un responsable est directement affecté à une direction ou un département et
-- encadre au moins un salarié actif de cette branche de l'organigramme.
create or replace view demandes.daily_heads as
 select p.id,p.name,u.name as unit_name
 from demandes.daily_people p
 join public.profiles f on f.id=p.id
 join public.v_employee_current e on e.employee_id=f.employee_id and e.is_active and e.archived_at is null
 join public.assignments a on a.employee_id=e.employee_id and a.archived_at is null
  and a.start_date<=current_date and (a.end_date is null or a.end_date>=current_date)
 join public.org_units u on u.id=a.org_unit_id and u.type in ('direction','departement') and u.archived_at is null
 where p.roles && array['manager','direction']
 and exists (
  select from public.v_employee_current sub
  join public.assignments sa on sa.employee_id=sub.employee_id and sa.archived_at is null
   and sa.start_date<=current_date and (sa.end_date is null or sa.end_date>=current_date)
  where sub.manager_id=e.employee_id and sub.is_active and sub.archived_at is null
    and u.id=any(public.org_unit_ancestors(sa.org_unit_id))
 );
revoke all on demandes.daily_heads from public,anon,authenticated;

create or replace function public.daily_requests(op text, body jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
 me demandes.daily_people; r demandes.daily; h demandes.daily_people; c demandes.daily_people;
 can_create boolean; msg text:=btrim(coalesce(body->>'note',''));
begin
 select * into me from demandes.daily_people where id=auth.uid();
 if me.id is null or public.mfa_ok() is not true then raise insufficient_privilege; end if;
 can_create:=me.roles && array['manager','superviseur'];
 if op='list' then
  return jsonb_build_object('me',me.id,'name',me.name,'create',can_create,
   'departments',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'parent',parent.name) order by u.name,parent.name,u.id)
    from public.org_units u left join public.org_units parent on parent.id=u.parent_id
    where can_create and u.type='departement' and u.archived_at is null),'[]'),
   'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'unit',p.unit_name)
    order by p.name,p.unit_name,p.id) from demandes.daily_heads p where can_create and p.id<>me.id),'[]'),
   'items',coalesce((select jsonb_agg(to_jsonb(d)||jsonb_build_object('events',
    (select jsonb_agg(to_jsonb(e) order by e.rev) from demandes.daily_events e where e.request_id=d.id))
    order by d.created desc) from demandes.daily d where me.id=d.requester
    or (me.id=d.hod and me.roles && array['manager','direction'])
    or (me.id=d.coo and ('direction'=any(me.roles) or (d.department_id is not null and 'manager'=any(me.roles))))),'[]'));
 end if;
 if length(msg)>2000 then raise exception 'Comment too long'; end if;
 if op='submit' and body->>'id' is null then
  if not can_create then raise insufficient_privilege; end if;
  r.id:=gen_random_uuid(); r.requester:=me.id; r.rev:=1; r.created:=now();
 else
  select * into r from demandes.daily where id=(body->>'id')::uuid for update;
  if not found or r.rev is distinct from (body->>'rev')::int then raise insufficient_privilege; end if;
  r.rev:=r.rev+1;
 end if;
 if op='submit' then
  if not can_create or r.requester<>me.id or coalesce(r.stage,'returned')<>'returned' then raise insufficient_privilege; end if;
  select * into h from demandes.daily_people where id=(body->>'hod')::uuid and id in (select id from demandes.daily_heads);
  select * into c from demandes.daily_people where id=(body->>'coo')::uuid and id in (select id from demandes.daily_heads);
  if h.id is null or c.id is null then raise insufficient_privilege; end if;
  r.hod:=h.id; r.coo:=c.id; r.names:=jsonb_build_array(me.name,h.name,c.name);
  r.job:=btrim(body->>'job'); r.department_id:=(body->>'department_id')::uuid;
  select name into r.department from public.org_units where id=r.department_id and type='departement' and archived_at is null;
  if not found then raise insufficient_privilege; end if;
  r.quantity:=(body->>'quantity')::int; r.starts:=(body->>'starts')::date;
  r.ends:=(body->>'ends')::date; r.shift:=body->>'shift'; r.stage:='hod';
  if not isfinite(r.starts) or not isfinite(r.ends) then raise exception 'Invalid dates'; end if;
 elsif op in ('approve','return') then
  if r.department_id is not null and not exists(select from demandes.daily_heads where id=me.id) then raise insufficient_privilege; end if;
  if not ((r.stage='hod' and me.id=r.hod and me.roles && array['manager','direction'])
   or (r.stage='coo' and me.id=r.coo and (r.department_id is not null or 'direction'=any(me.roles)))) then raise insufficient_privilege; end if;
  if op='return' and msg !~ '[^[:space:]]' then raise exception 'Reason required'; end if;
  r.stage:=case when op='return' then 'returned' when r.stage='hod' then 'coo' else 'approved' end;
 else raise insufficient_privilege;
 end if;
 if r.rev=1 then insert into demandes.daily select r.*;
 else
  update demandes.daily set (hod,coo,names,job,department,department_id,quantity,starts,ends,shift,stage,rev)=
  (r.hod,r.coo,r.names,r.job,r.department,r.department_id,r.quantity,r.starts,r.ends,r.shift,r.stage,r.rev) where id=r.id;
 end if;
 insert into demandes.daily_events(request_id,rev,actor,name,action,note,snapshot)
 values(r.id,r.rev,me.id,coalesce(me.name,''),op,msg,to_jsonb(r));
 return to_jsonb(r.id);
end $$;
revoke all on function public.daily_requests(text,jsonb) from public,anon;
grant execute on function public.daily_requests(text,jsonb) to authenticated;
commit;
