begin;
insert into public.exit_reasons(name,is_confidential,sort_order)
 select 'Départ à la retraite',false,80 where not exists
 (select from public.exit_reasons where name='Départ à la retraite' and archived_at is null);

create table if not exists hcm.departures(
 id uuid primary key default gen_random_uuid(),
 employee uuid not null references public.employees,
 contract uuid not null references public.contracts,
 reason uuid not null references public.exit_reasons,
 full_name text not null, last_day date not null, employer text not null, position text not null,
 hired date not null, evidence text not null, pension text,
 retention int not null check(retention>0), review_on date,
 author uuid not null, approved_by uuid, exit_id uuid unique references public.exits,
 stage text not null default 'proposed', failure text, applied_at timestamptz,
 archived_at timestamptz, created_at timestamptz not null default now(),
 check(hired<=last_day),check(author<>approved_by)
);
create unique index if not exists one_departure on hcm.departures(employee)
 where stage in ('proposed','approved','blocked');
create table if not exists hcm.departure_log(
 seq bigint generated always as identity primary key, dossier uuid references hcm.departures not null,
 task text not null, actor uuid, at_time timestamptz not null default clock_timestamp(),
 details jsonb not null default '{}');
create index if not exists departure_tasks on hcm.departure_log(dossier,task,seq desc);
revoke all on hcm.departures,hcm.departure_log from public,anon,authenticated;

-- Certaines politiques de libre-service reposent sur ce lien, même sans rôle.
-- Conserver le lien RH mais retirer l'identité en libre-service après sortie.
create or replace function public.my_employee_id() returns uuid
language sql stable security definer set search_path=pg_catalog,public as $$
 select p.employee_id from profiles p where p.id=auth.uid()
 and (not exists(select from hcm.departures d where d.employee=p.employee_id and d.stage in ('effective','archived'))
 or exists(select from user_roles ur where ur.user_id=p.id and ur.archived_at is null))
$$;
revoke execute on function public.my_employee_id() from public,anon;
grant execute on function public.my_employee_id() to authenticated,service_role;

create or replace function hcm.depart_right(e uuid,task_name text) returns boolean
language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce(auth.uid() is not null and mfa_ok() and my_employee_id() is distinct from e and
 case task_name
 when 'it' then has_role(auth.uid(),'admin_it') and has_permission('users','edit')
 when 'equipment' then has_role(auth.uid(),'manager') and is_subordinate(e,my_employee_id()) and has_permission_on('employees','view',e)
 when 'pay' then has_role(auth.uid(),'paie') and has_permission_on('compensation','edit',e)
 else hcm.allowed() and has_permission_on('employees','edit',e)
 and has_permission_on('contracts','view',e) and has_permission_on('sensitive_data','edit',e)
 end,false)
$$;

create or replace function public.departures() returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'employee',e.id,'name',concat_ws(' ',e.matricule,e.first_names,e.last_name),
 'last_day',d.last_day,'stage',d.stage,'tasks',rights.tasks,
 'canApprove',d.author<>auth.uid(),'author',case when rights.hr then d.author end,
 'events',coalesce((select jsonb_agg(jsonb_build_object('task',l.task,'at',l.at_time,'actor',l.actor,
 'details',case when l.task='pay' and not has_permission_on('compensation','view',e.id) then '{}'::jsonb else l.details end)
 order by l.seq desc) from hcm.departure_log l where l.dossier=d.id and
 (rights.hr or l.task=any(rights.tasks))),'[]'::jsonb)) ||
 case when rights.hr then jsonb_build_object('full_name',d.full_name,'reason',r.name,'position',d.position,'employer',d.employer,
 'hired',d.hired,'evidence',d.evidence,'pension',d.pension,'review',d.review_on,'failure',d.failure,
 'applied',d.applied_at,'retention',d.retention) else '{}' end order by d.created_at desc),'[]')
 from hcm.departures d join employees e on e.id=d.employee join exit_reasons r on r.id=d.reason
 cross join lateral (select hcm.depart_right(e.id,'hr') hr,
 array(select t from unnest(array['hr','it','equipment','pay']) t where hcm.depart_right(e.id,t)) tasks) rights
 where rights.hr or (cardinality(rights.tasks)>0 and d.stage in ('approved','blocked','effective'))
$$;

create or replace function public.departure_action(op text,p jsonb) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 d hcm.departures; u uuid:=auth.uid(); e uuid; c contracts; reason_key uuid;
 day date; detail jsonb:='{}'; note text:=nullif(trim(p->>'note'),''); ok boolean;
begin
 if op='propose' then
  e:=(p->>'employee')::uuid;
  if not hcm.depart_right(e,'hr') then raise insufficient_privilege; end if;
  perform 1 from employees where id=e and archived_at is null for update;
  if not found then raise exception 'Dossier inactif'; end if;
  day:=(p->>'day')::date;
  select id into strict reason_key from exit_reasons where archived_at is null and name=p->>'reason'
     and name in ('Démission','Licenciement','Départ à la retraite');
  select * into strict c from contracts where employee_id=e and archived_at is null
    and start_date<=day and coalesce(end_date,'infinity')>=day and terminated_on is null order by start_date desc limit 1;
  if exists(select from exits where employee_id=e and archived_at is null and exit_date>=c.start_date)
   or exists(select from contracts where employee_id=e and archived_at is null and start_date>day)
   or (p->>'reason'='Départ à la retraite' and nullif(trim(p->>'pension'),'') is null)
   or (p->>'hired')::date>c.start_date then raise exception 'Départ incompatible'; end if;
  insert into hcm.departures(employee,contract,reason,full_name,last_day,employer,position,hired,evidence,pension,retention,author)
  values(e,c.id,reason_key,(select concat_ws(' ',first_names,last_name) from employees where id=e),day,nullif(trim(p->>'employer'),''),nullif(trim(p->>'position'),''),
   (p->>'hired')::date,note,nullif(trim(p->>'pension'),''),(p->>'months')::int,u) returning * into d;
 else
  select * into strict d from hcm.departures where id=(p->>'id')::uuid for update;
  if not hcm.depart_right(d.employee,op) then raise insufficient_privilege; end if;
  if op='approve' and d.stage='proposed' and u<>d.author then
   update hcm.departures set approved_by=u,stage='approved' where id=d.id;
  elsif op='cancel' and d.stage in ('proposed','approved','blocked') and note is not null then
   update hcm.departures set stage='cancelled' where id=d.id;
   detail:=jsonb_build_object('note',note);
  elsif op in ('interview','it','equipment','pay','hr') and d.stage in ('approved','effective','blocked') and note is not null then
   ok:=coalesce((p->>'ok')::boolean,false);
   detail:=jsonb_build_object('note',note,'ok',ok);
   if op='pay' then
    if (p->>'amount')::bigint is null then raise exception 'Montant requis'; end if;
    detail:=detail||jsonb_build_object('amount',(p->>'amount')::bigint);
   end if;
  elsif op='archive' and d.stage='effective' then
   if exists(select from unnest(array['interview','it','equipment','pay','hr']) a
    where not coalesce((select (details->>'ok')::boolean from hcm.departure_log
     where dossier=d.id and task=a order by seq desc limit 1),false)) then raise exception 'Quitus incomplets'; end if;
   update hcm.departures set stage='archived',archived_at=now(),
    review_on=(current_date+make_interval(months=>retention))::date where id=d.id;
  else raise exception 'Transition refusée'; end if;
 end if;
 insert into hcm.departure_log(dossier,task,actor,details) values(d.id,op,u,detail);
 return d.id;
end $$;

-- Exécution par le propriétaire de la tâche uniquement, après le dernier jour travaillé.
create or replace function hcm.apply_departures() returns integer
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare d hcm.departures; account uuid; xid uuid; n int:=0; revoked int;
begin
 for d in select * from hcm.departures where stage in ('approved','blocked')
   and last_day<(now() at time zone 'Africa/Dakar')::date order by last_day for update skip locked loop
  begin
   perform 1 from employees where id=d.employee for update;
   if not exists(select from contracts where id=d.contract and employee_id=d.employee and archived_at is null
    and start_date<=d.last_day and coalesce(end_date,'infinity')>=d.last_day)
    or exists(select from contracts where employee_id=d.employee and archived_at is null and start_date>
       (select start_date from contracts where id=d.contract))
    then raise exception 'Contrat modifié ou réembauche'; end if;
   select id into xid from exits where employee_id=d.employee and archived_at is null
    and exit_date=d.last_day and reason_id=d.reason;
   if xid is null then
    insert into exits(employee_id,reason_id,exit_date) values(d.employee,d.reason,d.last_day) returning id into xid;
   end if;
   select id into account from profiles where employee_id=d.employee for update;
   update user_roles set archived_at=now() where user_id=account and archived_at is null;
   get diagnostics revoked=row_count;
   update hcm.departures set stage='effective',exit_id=xid,applied_at=now(),failure=null where id=d.id;
   insert into hcm.departure_log(dossier,task,details) values(d.id,'effective',jsonb_build_object('roles',revoked));
   n:=n+1;
  exception when others then
   update hcm.departures set stage='blocked',failure=sqlstate where id=d.id;
  end;
 end loop;
 return n;
end $$;
revoke all on function hcm.depart_right(uuid,text),hcm.apply_departures(),public.departures(),public.departure_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.departures(),public.departure_action(text,jsonb) to authenticated;
select cron.schedule('fabri-departs','*/5 * * * *','select hcm.apply_departures()');
commit;
