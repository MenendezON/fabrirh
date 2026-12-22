-- Exécuter après validation de la transaction du script 21.
begin;
insert into public.roles(code,label,requires_mfa,sort_order)
values('superviseur','Superviseur',false,55) on conflict(code) do nothing;

-- Les dossiers antérieurs restent traitables, aucune nouvelle demande directe aux RH.
create or replace function demandes.stop_old_daily() returns trigger language plpgsql
set search_path=pg_catalog as $$
begin
 raise exception 'Utiliser le circuit HOD / COO';
end $$;
drop trigger if exists stop_old_daily on demandes.hr_requests;
create trigger stop_old_daily before insert on demandes.hr_requests
 for each row when (new.kind='daily') execute function demandes.stop_old_daily();

create or replace view demandes.daily_people as
 select p.id,coalesce(nullif(btrim(p.name),''),nullif(btrim(concat_ws(' ',e.first_names,e.last_name)),''),p.id::text) as name,p.roles
 from demandes.people p left join public.employees e on e.id=p.employee_id;
revoke all on demandes.daily_people from public,anon,authenticated;

create table if not exists demandes.daily (
 id uuid primary key default gen_random_uuid(),
 requester uuid not null references public.profiles(id),
 hod uuid not null references public.profiles(id),
 coo uuid not null references public.profiles(id),
 job text not null check(length(job) between 1 and 160),
 department text not null check(length(department) between 1 and 160),
 quantity int not null check(quantity>0),
 starts date not null, ends date not null check(ends>=starts),
 shift text not null check(shift in ('morning','evening')),
 created timestamptz not null default now(),
 stage text not null default 'hod' check(stage in ('hod','coo','returned','approved')),
 rev int not null default 1,
 names jsonb not null,
 check(requester<>hod and requester<>coo and hod<>coo)
);
create table if not exists demandes.daily_events (
 request_id uuid references demandes.daily(id), rev int,
 actor uuid not null, name text not null, action text not null,
 note text not null, happened timestamptz default clock_timestamp(),
 snapshot jsonb not null, primary key(request_id,rev)
);
alter table demandes.daily enable row level security;
alter table demandes.daily_events enable row level security;
revoke all on demandes.daily,demandes.daily_events from public,anon,authenticated;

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
   'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,
    'director','direction'=any(p.roles)) order by p.name)
    from demandes.daily_people p where can_create and p.id<>me.id and p.roles && array['manager','direction']),'[]'),
   'items',coalesce((select jsonb_agg(to_jsonb(d)||jsonb_build_object('events',
    (select jsonb_agg(to_jsonb(e) order by e.rev) from demandes.daily_events e where e.request_id=d.id))
    order by d.created desc) from demandes.daily d where me.id=d.requester
    or (me.id=d.hod and me.roles && array['manager','direction'])
    or (me.id=d.coo and 'direction'=any(me.roles))),'[]'));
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
  select * into h from demandes.daily_people where id=(body->>'hod')::uuid and roles && array['manager','direction'];
  select * into c from demandes.daily_people where id=(body->>'coo')::uuid and 'direction'=any(roles);
  if h.id is null or c.id is null then raise insufficient_privilege; end if;
  r.hod:=h.id; r.coo:=c.id; r.names:=jsonb_build_array(me.name,h.name,c.name);
  r.job:=btrim(body->>'job'); r.department:=btrim(body->>'department');
  r.quantity:=(body->>'quantity')::int; r.starts:=(body->>'starts')::date;
  r.ends:=(body->>'ends')::date; r.shift:=body->>'shift'; r.stage:='hod';
  if not isfinite(r.starts) or not isfinite(r.ends) then raise exception 'Invalid dates'; end if;
 elsif op in ('approve','return') then
  if not ((r.stage='hod' and me.id=r.hod and me.roles && array['manager','direction'])
   or (r.stage='coo' and me.id=r.coo and 'direction'=any(me.roles))) then raise insufficient_privilege; end if;
  if op='return' and msg !~ '[^[:space:]]' then raise exception 'Reason required'; end if;
  r.stage:=case when op='return' then 'returned' when r.stage='hod' then 'coo' else 'approved' end;
 else raise insufficient_privilege;
 end if;
 if r.rev=1 then insert into demandes.daily select r.*;
 else
  update demandes.daily set (hod,coo,names,job,department,quantity,starts,ends,shift,stage,rev)=
  (r.hod,r.coo,r.names,r.job,r.department,r.quantity,r.starts,r.ends,r.shift,r.stage,r.rev) where id=r.id;
 end if;
 insert into demandes.daily_events(request_id,rev,actor,name,action,note,snapshot)
 values(r.id,r.rev,me.id,coalesce(me.name,''),op,msg,to_jsonb(r));
 return to_jsonb(r.id);
end $$;
revoke all on function public.daily_requests(text,jsonb) from public,anon;
grant execute on function public.daily_requests(text,jsonb) to authenticated;
commit;
