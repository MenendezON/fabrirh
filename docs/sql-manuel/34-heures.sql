-- Après 33. Les heures historiques gardent leurs décisions et leurs pièces.
begin;
create table if not exists demandes.hs_config (
 singleton boolean primary key default true check(singleton),
 minutes integer check(minutes between 1 and 1440),
 shifts text[] not null default '{}', holidays date[] not null default '{}'
);
insert into demandes.hs_config(singleton) values(true) on conflict do nothing;
create table if not exists demandes.hs (
 id uuid primary key default gen_random_uuid(),
 created timestamptz not null default now(), owner_id uuid not null references public.profiles,
 requester text not null, hod uuid not null references public.profiles, reviewer text not null,
 department uuid not null, unit_name text not null, reason text not null, shift text,
 starts date not null, ends date not null, plan jsonb not null,
 stage text not null check(stage in ('hod','returned','approved','review','pay','closed','cancelled')),
 rev integer not null default 1, history jsonb not null default '[]', actual jsonb, settlement jsonb,
 check(owner_id<>hod)
);
alter table demandes.hs enable row level security;
alter table demandes.hs_config enable row level security;
revoke all on demandes.hs,demandes.hs_config from public,anon,authenticated;

create or replace function demandes.stop_old_extra() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind='extra' then raise exception 'Utiliser le circuit HOD des heures supplémentaires'; end if;
 return new;
end $$;
drop trigger if exists stop_old_extra on demandes.hr_requests;
create trigger stop_old_extra before insert on demandes.hr_requests for each row execute function demandes.stop_old_extra();

create or replace view demandes.hs_staff as
 with recursive units as (
 select id as dept,id as unit_id from public.org_units where type='departement' and archived_at is null
 union
 select units.dept,u.id from units join public.org_units u on u.parent_id=units.unit_id where u.archived_at is null and u.type<>'departement'
 )
 select distinct u.dept,e.employee_id as id,e.matricule as code,concat_ws(' ',e.first_names,e.last_name) as name
 from units u join public.v_employee_current e on e.org_unit_id=u.unit_id where e.is_active and e.archived_at is null;
revoke all on demandes.hs_staff from public,anon,authenticated;
create or replace function demandes.hs_visible(r demandes.hs,uid uuid,roles text[]) returns boolean
language sql stable set search_path='' as $$
 select r.owner_id=uid or (r.hod=uid and exists(select from demandes.daily_managers where id=uid))
 or ((r.stage in ('approved','review','pay','closed') or (r.stage='cancelled' and r.history->-2->>'action'='approve')) and roles && array['paie','drh','gestionnaire_rh'])
$$;
revoke all on function demandes.hs_visible(demandes.hs,uuid,text[]) from public,anon,authenticated;
create or replace function demandes.file_access(k text,rid uuid,writing boolean) returns boolean
language sql stable set search_path=pg_catalog as $$
 select exists(select from demandes.people p where p.id=auth.uid() and public.mfa_ok() and (
 (not writing and (
  (k='contact' and exists(select from public.contact_change_requests a where a.id=rid and a.archived_at is null and (a.employee_id=public.my_employee_id() or public.has_permission_on('employees','edit',a.employee_id))))
  or (k='document' and exists(select from public.document_requests a where a.id=rid and a.archived_at is null and (a.employee_id=public.my_employee_id() or public.has_permission_on('employees','edit',a.employee_id))))
  or (k='access' and exists(select from public.access_requests a where a.id=rid and a.archived_at is null and (public.has_permission('users','view') or public.has_permission_on('employees','edit',a.employee_id))))
 )) or (k='daily' and exists(select from demandes.daily d where d.id=rid and (
 (p.id=d.requester and (not writing or d.stage='returned')) or
 (not writing and p.id in (d.hod,d.coo) and exists(select from demandes.daily_managers where id=p.id)) or
 (d.stage in ('approved','sending','running','confirmed','cancel_pending','closed','cancelled') and
 ((p.id=demandes.focal() and (not writing or d.stage in ('approved','running','confirmed'))) or (not writing and 'drh'=any(p.roles)))))))
 or (k='overtime' and exists(select from demandes.hs h where h.id=rid and demandes.hs_visible(h,p.id,p.roles) and (not writing or (p.id=h.owner_id and h.stage='returned'))))
 or exists(select from demandes.hr_requests r where r.id=rid and r.kind=k and r.archived_at is null and (
 (r.owner_id=p.id and (not writing or r.stage in ('returned','rejected'))) or
 (not writing and (p.id=r.supervisor or (k='extra' and p.roles && array['drh','gestionnaire_rh']) or
 (k='travel' and r.stage in ('dispatch','quotes','awarded','ordered','issued') and (p.handler or p.roles && array['direction','drh']))))))
 ))
$$;

create or replace function public.overtime(op text,body jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog set timezone='Africa/Dakar' as $$
declare
 me demandes.people; r demandes.hs; cfg demandes.hs_config; hr boolean; payroll boolean; manager boolean;
 x jsonb; y jsonb; a jsonb; items jsonb:='[]'; note text:=nullif(btrim(body->>'note'),'');
 emp demandes.hs_staff; d date; h timestamp; z timestamp; cut timestamp; mins int; tariff int; cost bigint;
 prior demandes.hs; category text; reason text; cur timestamp:=localtimestamp; page integer:=greatest(0,(body->>'page')::int);
begin
 select * into strict me from demandes.people where id=auth.uid();
 if public.mfa_ok() is not true then raise insufficient_privilege; end if;
 hr:=coalesce(me.roles && array['drh','gestionnaire_rh'],false);
 payroll:=coalesce('paie'=any(me.roles),false);
 manager:=exists(select from demandes.daily_managers where id=me.id);
 select * into strict cfg from demandes.hs_config;
 if op='settings' then
  if not coalesce('drh'=any(me.roles),false) then raise insufficient_privilege; end if;
  if body->>'minutes' is null or jsonb_typeof(body->'shifts') is distinct from 'array'
    or jsonb_typeof(body->'holidays') is distinct from 'array' then raise exception 'Configuration';end if;
  update demandes.hs_config set minutes=(body->>'minutes')::int,
   shifts=array(select distinct btrim(value) from jsonb_array_elements_text(body->'shifts') where btrim(value)<>''),
   holidays=array(select distinct value::date from jsonb_array_elements_text(body->'holidays'));
  return 'true';
 elsif op='list' then
  return jsonb_build_object('me',me.id,'manager',manager,'hr',hr,'payroll',payroll,'admin','drh'=any(me.roles),
    'config',to_jsonb(cfg),'draft',(select content from demandes.drafts where owner_id=me.id and kind='overtime'),
    'departments',array(select jsonb_build_object('id',id,'name',name) from public.org_units
      where manager and type='departement' and archived_at is null order by name),
    'heads',array(select distinct jsonb_build_object('id',id,'name',name||' · '||matricule) from demandes.daily_managers
      where manager and id<>me.id),
    'rows',array(select (to_jsonb(s)-'settlement')||jsonb_build_object('settlement',case when payroll and me.id not in(s.owner_id,s.hod) then s.settlement end)
      from demandes.hs s where demandes.hs_visible(s,me.id,me.roles)
      and (body->>'focus' is null or s.id=(body->>'focus')::uuid) order by created desc,id limit 20 offset page*20));
 elsif op='staff' and manager then
  return to_jsonb(array(select to_jsonb(t) from demandes.hs_staff t where dept=(body->>'department')::uuid and id<>me.employee_id order by name));
 end if;
 if op<>'create' then
  select * into strict r from demandes.hs where id=(body->>'id')::uuid for update;
  prior:=r;
  if r.rev is distinct from (body->>'rev')::int or not demandes.hs_visible(r,me.id,me.roles) then raise insufficient_privilege;end if;
 end if;
 if op in ('create','resubmit') then
  if not manager or (op='resubmit' and (r.stage<>'returned' or r.owner_id<>me.id)) then raise insufficient_privilege;end if;
  r.hod:=(body->>'hod')::uuid;
  select name into strict r.reviewer from demandes.daily_managers where id=r.hod and id<>me.id limit 1;
  r.department:=(body->>'department')::uuid;
  select name into strict r.unit_name from public.org_units where id=r.department and type='departement' and archived_at is null;
  r.starts:=(body->>'starts')::date;r.ends:=(body->>'ends')::date;
  r.shift:=nullif(body->>'shift','');r.reason:=nullif(btrim(body->>'reason'),'');
  if ((r.starts>=current_date or (op='resubmit' and r.starts=prior.starts and r.ends=prior.ends)) and r.ends>=r.starts and isfinite(r.ends)) is not true or r.reason is null
    or (r.shift is not null and not r.shift=any(cfg.shifts)) or jsonb_array_length(body->'plan') is null
    or jsonb_array_length(body->'plan')=0 then raise exception 'Période, motif, shift ou équipe invalide'; end if;
  for x in select value from jsonb_array_elements(body->'plan') loop
   select * into strict emp from demandes.hs_staff where id=(x->>'id')::uuid and dept=r.department and id<>me.employee_id;
   if (x->>'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and x->>'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     and x->>'start'<>x->>'end') is not true or items @> jsonb_build_array(jsonb_build_object('id',emp.id)) then raise exception 'Horaires ou doublon'; end if;
   items:=items||jsonb_build_object('id',emp.id,'code',emp.code,'name',emp.name,'start',x->>'start','end',x->>'end');
  end loop;
  r.plan:=items;r.stage:='hod';
  if op='create' then
   insert into demandes.hs(owner_id,requester,hod,reviewer,department,unit_name,starts,ends,shift,reason,plan,stage)
    values(me.id,coalesce(me.name,'—'),r.hod,r.reviewer,r.department,r.unit_name,r.starts,r.ends,r.shift,r.reason,r.plan,r.stage) returning * into r;
   perform demandes.finish_draft('overtime',r.id);
  end if;
 elsif op='cancel' and me.id=r.owner_id and r.stage in ('hod','returned','approved') and note is not null then r.stage:='cancelled';
 elsif op='approve' and r.stage='hod' and me.id=r.hod then r.stage:='approved';
 elsif op='return' and note is not null and ((r.stage='hod' and me.id=r.hod) or
  (me.id not in (r.owner_id,r.hod) and ((r.stage='review' and hr) or (r.stage in ('approved','pay') and payroll)))) then
  r.stage:='returned';r.actual:=null;
 elsif op='import' and payroll and r.stage='approved' and me.id not in (r.owner_id,r.hod) then
  if current_date<r.ends or jsonb_array_length(body->'rows') is distinct from jsonb_array_length(r.plan)*(r.ends-r.starts+1)
   then raise exception 'Pointage incomplet ou période non terminée';end if;
  for x in select value from jsonb_array_elements(r.plan) loop
   for d in select generate_series(r.starts::timestamp,r.ends::timestamp,'1 day')::date loop
    select value into strict y from jsonb_array_elements(body->'rows')
     where value->>'code'=x->>'code' and value->>'date'=d::text;
    if d+(x->>'end')::time+(case when x->>'end'<x->>'start' then interval '1 day' else interval '0' end)>cur then raise exception 'Période en cours';end if;
    if y->>'start'='ABS' and y->>'end'='ABS' then
      items:=items||jsonb_build_object('code',x->>'code','date',d,'minutes',0,'kind','absent');
      continue;
    end if;
    if (y->>'start' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and y->>'end' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     and y->>'start'<>y->>'end') is not true then raise exception 'Heures invalides';end if;
    h:=d+(y->>'start')::time;z:=d+(y->>'end')::time;
    if z<h then z:=z+interval '1 day';end if;
    if z>cur or exists(select from jsonb_array_elements(items) i where i->>'code'=x->>'code' and (i->>'until')::timestamp>h) then raise exception 'Pointages futurs ou superposés';end if;
    while h<z loop
     cut:=least(z,date_trunc('day',h)+interval '1 day');
     category:=case when h::date=any(cfg.holidays) then 'holiday' when extract(isodow from h)>=6 then 'weekend' else 'weekday' end;
     if category='weekend' and cfg.minutes is null then raise exception 'Durée du forfait à configurer';end if;
     items:=items||jsonb_build_object('code',x->>'code','date',h::date,'start',to_char(h,'HH24:MI'),'end',to_char(cut,'HH24:MI'),
       'until',cut,'minutes',extract(epoch from cut-h)::int/60,'kind',category);
     h:=cut;
    end loop;
   end loop;
  end loop;
  r.actual:=jsonb_build_object('rows',items,'base',cfg.minutes);r.stage:='review';
 elsif op='check' and r.stage='review' and hr and me.id not in (r.owner_id,r.hod) then r.stage:='pay';
 elsif op='settle' and r.stage='pay' and payroll and me.id not in (r.owner_id,r.hod) then
  for x in select value from jsonb_array_elements(r.actual->'rows') loop
   mins:=(x->>'minutes')::int;tariff:=null;
   if x->>'kind'='weekend' then
    tariff:=(body->'rates'->>(x->>'code'))::int;
    if tariff is null or tariff not in (7500,10000,15000) then raise exception 'Forfait';end if;
    cost:=round(tariff::numeric*mins/(r.actual->>'base')::int);
   elsif mins=0 then cost:=0;
   else
    cost:=(body->'amounts'->>jsonb_array_length(items))::bigint;
    if cost is null or cost<=0 then raise exception 'Montant légal requis';end if;
   end if;
   items:=items||jsonb_build_object('amount',cost,'rate',tariff);
  end loop;
  r.settlement:=items;r.stage:='closed';
 else raise insufficient_privilege;
 end if;
 if op<>'create' then r.rev:=r.rev+1;end if;
 r.history:=r.history||jsonb_build_object('action',op,'actor',me.name,'at',now(),'note',case when op in ('return','cancel') then note end,
 'proposal',case when op in ('create','resubmit') then jsonb_build_object('hod',r.reviewer,'department',r.unit_name,'reason',r.reason,'starts',r.starts,'ends',r.ends,'shift',r.shift,'plan',r.plan) end);
 update demandes.hs set rev=r.rev,stage=r.stage,hod=r.hod,reviewer=r.reviewer,department=r.department,unit_name=r.unit_name,
 starts=r.starts,ends=r.ends,reason=r.reason,shift=r.shift,plan=r.plan,history=r.history,actual=r.actual,settlement=r.settlement where id=r.id;
 insert into public.notifications(user_id,kind,payload,dedupe_key)
 select p.id,'hr_request',jsonb_build_object('request_id',r.id,'overtime',true,'title','Heures supplémentaires / Overtime',
 'message','HS-'||left(r.id::text,8)||' · '||case op when 'approve' then 'HOD validé / Approved' when 'return' then 'À corriger / Revise'
 when 'cancel' then 'Annulée / Cancelled' when 'import' then 'Contrôle RH / HR review' when 'check' then 'À traiter en paie / Payroll'
 when 'settle' then 'Clôturée / Closed' else 'Validation HOD / HOD review' end),r.id::text||':'||r.rev::text
 from demandes.people p where p.id=r.owner_id or (p.id<>me.id and (p.id=r.hod or
 (op in ('approve','import','check','settle') and p.roles && array['drh','gestionnaire_rh','paie']) or
 (op='cancel' and prior.stage='approved' and p.roles && array['drh','gestionnaire_rh','paie'])));
 return to_jsonb(r.id);
end $$;
revoke all on function public.overtime(text,jsonb) from public,anon;
grant execute on function public.overtime(text,jsonb) to authenticated;
commit;
