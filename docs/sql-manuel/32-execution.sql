-- Après 31. Aucun destinataire ni tarif par défaut.
begin;
create table if not exists demandes.daily_config(
 singleton boolean primary key default true check(singleton),
 lead_id uuid not null references public.profiles, backups uuid[] not null default '{}',
 acting uuid references public.profiles, supplier text not null check(length(supplier) between 1 and 120),
 email text not null check(email ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'),
 rate int not null check(rate>0), changed_by uuid not null, changed_at timestamptz default now()
);
create table if not exists demandes.work_orders(
 request_id uuid primary key references demandes.daily, number bigint generated always as identity unique,
 supplier text not null,email text not null,rate int not null, issued timestamptz not null default now(),
 pdf bytea, sent timestamptz, failed boolean default false, attempts int default 0,
 retry_at timestamptz default now(), cancellation_sent timestamptz
);
alter table demandes.daily add column if not exists attendance jsonb not null default '{}';
alter table demandes.daily add column if not exists taken_by uuid;
alter table demandes.daily drop constraint if exists daily_stage_check;
alter table demandes.daily add constraint daily_stage_check check(stage in
('returned','hod','coo','approved','sending','running','cancel_pending','cancelled','confirmed','closed'));
create or replace view demandes.focal_people as
 select p.id,coalesce(nullif(trim(concat_ws(' ',e.first_names,e.last_name)),''),p.name) as name
 from demandes.people p join public.v_employee_current e on e.employee_id=p.employee_id
 where e.archived_at is null and e.is_active;
create or replace function demandes.focal() returns uuid language sql stable set search_path=pg_catalog as $$
 select p.id from demandes.daily_config c join demandes.focal_people p on p.id=coalesce(c.acting,c.lead_id)
$$;
create or replace function demandes.prepare_order(r demandes.daily) returns void language plpgsql set search_path=pg_catalog as $$
begin
 insert into demandes.work_orders(request_id,supplier,email,rate)
 select r.id,c.supplier,c.email,c.rate from demandes.daily_config c on conflict do nothing;
end $$;

-- Un brouillon par type et par auteur. Les passeports sont exclus.
create table if not exists demandes.drafts(
 owner_id uuid not null, kind text not null, content jsonb not null, updated timestamptz default now(),
 primary key(owner_id,kind)
);
create table if not exists demandes.files(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null,kind text not null,
 request_id uuid,filename text not null,created timestamptz not null default now()
);
do $$ declare t text; begin
 foreach t in array array['daily_config','work_orders','drafts','files'] loop
 execute format('alter table demandes.%I enable row level security',t);
 execute format('revoke all on demandes.%I from public,anon,authenticated',t);
 end loop;
end $$;
revoke all on demandes.focal_people from public,anon,authenticated;
revoke all on function demandes.focal(),demandes.prepare_order(demandes.daily) from public,anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('request-files','request-files',false,10485760,array['application/pdf','image/jpeg','image/png','application/msword','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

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
 or exists(select from demandes.hr_requests r where r.id=rid and r.kind=k and r.archived_at is null and (
 (r.owner_id=p.id and (not writing or r.stage in ('returned','rejected'))) or
 (not writing and (p.id=r.supervisor or (k='extra' and p.roles && array['drh','gestionnaire_rh']) or
 (k='travel' and r.stage in ('dispatch','quotes','awarded','ordered','issued') and (p.handler or p.roles && array['direction','drh']))))))
 ))
$$;
create or replace function public.request_file_allowed(path text,writing boolean) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select public.mfa_ok() and exists(select from demandes.files f join demandes.people p on p.id=auth.uid()
 where f.id::text=path and (not writing or f.owner_id=p.id) and
 (case when f.request_id is null then p.id=f.owner_id else demandes.file_access(f.kind,f.request_id,writing) end))
$$;
revoke all on function demandes.file_access(text,uuid,boolean), public.request_file_allowed(text,boolean) from public,anon,authenticated;
grant execute on function public.request_file_allowed(text,boolean) to authenticated;
drop policy if exists request_files_read on storage.objects;
create policy request_files_read on storage.objects for select to authenticated using(bucket_id='request-files' and public.request_file_allowed(name,false));
drop policy if exists request_files_upload on storage.objects;
create policy request_files_upload on storage.objects for insert to authenticated with check(bucket_id='request-files' and public.request_file_allowed(name,true));
drop policy if exists request_files_remove on storage.objects;
create policy request_files_remove on storage.objects for delete to authenticated using(bucket_id='request-files' and public.request_file_allowed(name,true));

create or replace function demandes.finish_draft(k text,rid uuid) returns void language plpgsql set search_path=pg_catalog as $$
begin
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text||k));
 update demandes.files set request_id=rid where owner_id=auth.uid() and kind=k and request_id is null;
 delete from demandes.drafts where owner_id=auth.uid() and kind=k;
end $$;
revoke all on function demandes.finish_draft(text,uuid) from public,anon,authenticated;
create or replace function demandes.link_employee_request() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare k text:=tg_argv[0];
begin
 if auth.uid() is null then return new; end if;
 if k='access' then
  perform demandes.finish_draft('access_'||new.employee_id,new.id);
  update demandes.files set kind='access' where request_id=new.id and kind='access_'||new.employee_id;
 else perform demandes.finish_draft(k,new.id); end if;
 return new;
end $$;
revoke all on function demandes.link_employee_request() from public,anon,authenticated;
drop trigger if exists link_employee_request on public.contact_change_requests;
create trigger link_employee_request after insert on public.contact_change_requests for each row execute function demandes.link_employee_request('contact');
drop trigger if exists link_employee_request on public.document_requests;
create trigger link_employee_request after insert on public.document_requests for each row execute function demandes.link_employee_request('document');
drop trigger if exists link_employee_request on public.access_requests;
create trigger link_employee_request after insert on public.access_requests for each row execute function demandes.link_employee_request('access');
create or replace function public.request_tools(op text,body jsonb) returns jsonb
 language plpgsql security definer set search_path=pg_catalog as $$
declare me demandes.people; k text:=body->>'kind'; rid uuid:=(body->>'id')::uuid; doc jsonb:=body->'data';
 f uuid; fname text:=body->>'name'; r demandes.daily; backup uuid[]; v uuid;
begin
 select * into strict me from demandes.people where id=auth.uid();
 if public.mfa_ok() is not true then raise insufficient_privilege; end if;
 if op='configure' and 'drh'=any(me.roles) then
 backup:=array(select distinct value::uuid from jsonb_array_elements_text(body->'backups'));
 if (body->>'lead')::uuid=any(backup) or (nullif(body->>'acting','') is not null and not (body->>'acting')::uuid=any(backup))
 or exists(select from unnest(backup||(body->>'lead')::uuid) t where not exists(select from demandes.focal_people p where p.id=t))
 then raise insufficient_privilege; end if;
 insert into demandes.daily_config(lead_id,backups,acting,supplier,email,rate,changed_by)
 values((body->>'lead')::uuid,backup,nullif(body->>'acting','')::uuid,trim(body->>'supplier'),trim(body->>'email'),(body->>'rate')::int,me.id)
 on conflict(singleton) do update set lead_id=excluded.lead_id,backups=excluded.backups,acting=excluded.acting,
 supplier=excluded.supplier,email=excluded.email,rate=excluded.rate,changed_by=me.id,changed_at=now();
 for r in select * from demandes.daily where stage in ('approved','sending','running','cancel_pending','confirmed') for update loop
 if r.stage='approved' then perform demandes.prepare_order(r); end if;
 insert into public.notifications(user_id,kind,payload) values(demandes.focal(),'daily_request',jsonb_build_object('request_id',r.id,'event','work_pending','rev',r.rev));
 end loop;
 return 'true';
 elsif op='pdf' then
 select * into strict r from demandes.daily where id=rid;
 if me.id<>r.requester and me.id is distinct from demandes.focal() and not ('drh'=any(me.roles)) then raise insufficient_privilege; end if;
 return (select to_jsonb(encode(pdf,'base64')) from demandes.work_orders where request_id=rid);
 end if;
 if k is null or (k !~ '^[a-z_]{2,36}$' and k !~ '^access_[a-f0-9-]{36}$') then raise insufficient_privilege; end if;
 if rid is null then
 perform pg_advisory_xact_lock(hashtext(me.id::text||k));
 if op='read' then return (select content from demandes.drafts where owner_id=me.id and kind=k);
 elsif op='draft' then
 if jsonb_typeof(doc) is distinct from 'object' or length(doc::text)>64000 or doc::text ~* '"(passport[^"]*|password|token)"[ ]*:' then raise exception 'Draft';end if;
 insert into demandes.drafts(owner_id,kind,content) values(me.id,k,doc)
 on conflict(owner_id,kind) do update set content=excluded.content,updated=now();
 return 'true';
 elsif op='discard' then
 delete from demandes.drafts where owner_id=me.id and kind=k;
 return 'true';
 end if;
 else
 perform pg_advisory_xact_lock(hashtext(rid::text));
 if not demandes.file_access(k,rid,op<>'files') then raise insufficient_privilege; end if;
 end if;
 if op='files' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',filename,'mine',owner_id=me.id) order by created)
 from demandes.files where kind=k and request_id is not distinct from rid and (rid is not null or owner_id=me.id)),'[]');
 elsif op='reserve' then
 if length(fname)>180 or (fname ~* '[.](pdf|docx?|xlsx?|jpe?g|png)$') is not true or
 (select count(*) from demandes.files where kind=k and request_id is not distinct from rid and (rid is not null or owner_id=me.id))>=5 then raise exception 'Files';end if;
 insert into demandes.files(owner_id,kind,request_id,filename) values(me.id,k,rid,fname) returning id into f;
 return to_jsonb(f);
 elsif op='remove' then
 delete from demandes.files where id=(body->>'file')::uuid and owner_id=me.id and kind=k and request_id is not distinct from rid;
 return 'true';
 end if;
 raise insufficient_privilege;
end $$;
revoke all on function public.request_tools(text,jsonb) from public,anon;
grant execute on function public.request_tools(text,jsonb) to authenticated;
-- Notifications étendues

create or replace function demandes.notify_daily_event() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
declare
 r demandes.daily;
 event_key text;
 reviewer uuid;
begin
 select * into strict r from demandes.daily where id=new.request_id and rev=new.rev;
 case new.action
  when 'submit' then
    event_key:=case when new.rev=1 then 'submitted' else 'resubmitted' end;
    reviewer:=r.hod;
  when 'approve' then
    if r.stage='coo' then
      event_key:='hod_approved';
      reviewer:=r.coo;
    else
      event_key:='coo_approved'; reviewer:=demandes.focal();
    end if;
  when 'return' then
    event_key:=case when new.actor=r.hod then 'hod_returned' else 'coo_returned' end;
  else
   event_key:=new.action;
   reviewer:=case when new.action='cancel' and new.snapshot->>'previous'='hod' then r.hod
                  when new.action='cancel' and new.snapshot->>'previous'='coo' then r.coo
                  else demandes.focal() end;

 end case;

 -- Aucun commentaire ni renseignement personnel dans la cloche.
 insert into public.notifications(user_id,kind,payload,dedupe_key)
 select recipient,'daily_request',
   jsonb_build_object('request_id',r.id,'rev',new.rev,'event',label),
   r.id::text||':'||new.rev::text
 from (values (r.requester,event_key),
       (reviewer,case when new.action not in ('submit','approve') or r.stage='approved' then 'work_pending' when reviewer=r.hod then 'hod_pending' else 'coo_pending' end)
 ) targets(recipient,label)
 where recipient is not null
 on conflict (user_id,kind,dedupe_key) where dedupe_key is not null do nothing;
 return new;
end $$;
revoke all on function demandes.notify_daily_event() from public,anon,authenticated;
drop trigger if exists daily_notifications on demandes.daily_events;
create trigger daily_notifications after insert on demandes.daily_events
 for each row execute function demandes.notify_daily_event();
create or replace function public.daily_requests(op text, body jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
 me demandes.daily_people; r demandes.daily; h demandes.daily_people; c demandes.daily_people;
 admin boolean; focal boolean; previous text; day date; qty int; can_create boolean; msg text:=btrim(coalesce(body->>'note',''));
begin
 select * into me from demandes.daily_people where id=auth.uid();
 if me.id is null or public.mfa_ok() is not true then raise insufficient_privilege; end if;
 admin:='drh'=any(me.roles);
 focal:=coalesce(me.id=demandes.focal(),false);
 can_create:=me.roles && array['manager','superviseur'];
 if op='list' then
  return jsonb_build_object('me',me.id,'name',me.name,'create',can_create,'admin',admin,'focal',focal,
   'draft',(select content from demandes.drafts where owner_id=me.id and kind='daily'),
   'config',case when admin then (select to_jsonb(cfg) from demandes.daily_config cfg) end,
   'staff',array(select to_jsonb(p) from demandes.focal_people p where admin order by p.name),
   'departments',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'parent',parent.name) order by u.name,parent.name,u.id)
    from public.org_units u left join public.org_units parent on parent.id=u.parent_id
    where can_create and u.type='departement' and u.archived_at is null),'[]'),
   'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'unit',p.unit_name,'number',p.matricule)
    order by p.name,p.unit_name,p.id) from demandes.daily_managers p where can_create and p.id is distinct from me.id),'[]'),
   'items',coalesce((select jsonb_agg(to_jsonb(d)||jsonb_build_object(
    'order',(select jsonb_build_object('number',w.number,'rate',w.rate,'supplier',w.supplier,'pdf',w.pdf is not null,
       'sent',w.sent,'failed',w.failed,'cancellation_sent',w.cancellation_sent)
       from demandes.work_orders w where w.request_id=d.id and (admin or focal or d.requester=me.id)),
    'events',
    (select jsonb_agg(to_jsonb(e) order by e.rev) from demandes.daily_events e where e.request_id=d.id))
    order by d.created desc) from demandes.daily d where me.id=d.requester
    or ((admin or focal) and d.stage in ('approved','sending','running','cancel_pending','confirmed','closed','cancelled'))
    or (d.department_id is not null and me.id in (d.hod,d.coo)
        and exists(select from demandes.daily_managers where id=me.id))
    or (d.department_id is null and ((me.id=d.hod and me.roles && array['manager','direction'])
        or (me.id=d.coo and 'direction'=any(me.roles))))),'[]'));
 end if;
 if length(msg)>2000 then raise exception 'Comment too long'; end if;
 if op='submit' and body->>'id' is null then
  if not can_create then raise insufficient_privilege; end if;
  r.attendance:='{}'; r.id:=gen_random_uuid(); r.requester:=me.id; r.rev:=1; r.created:=now();
 else
  select * into r from demandes.daily where id=(body->>'id')::uuid for update;
  if not found or r.rev is distinct from (body->>'rev')::int then raise insufficient_privilege; end if;
  previous:=r.stage; r.rev:=r.rev+1;
 end if;
 if op='submit' then
  if not can_create or r.requester<>me.id or coalesce(r.stage,'returned')<>'returned' then raise insufficient_privilege; end if;
  select * into h from demandes.daily_people where id=(body->>'hod')::uuid and id in (select id from demandes.daily_managers);
  select * into c from demandes.daily_people where id=(body->>'coo')::uuid and id in (select id from demandes.daily_managers);
  if h.id is null or c.id is null then raise insufficient_privilege; end if;
  r.hod:=h.id; r.coo:=c.id; r.names:=jsonb_build_array(me.name,h.name,c.name);
  r.job:=btrim(body->>'job'); r.department_id:=(body->>'department_id')::uuid;
  select name into r.department from public.org_units where id=r.department_id and type='departement' and archived_at is null;
  if not found then raise insufficient_privilege; end if;
  r.quantity:=(body->>'quantity')::int; r.starts:=(body->>'starts')::date;
  r.ends:=(body->>'ends')::date; r.shift:=body->>'shift'; r.stage:='hod';
  if not isfinite(r.starts) or not isfinite(r.ends) then raise exception 'Invalid dates'; end if;
 elsif op in ('approve','return') then
  if r.department_id is not null and not exists(select from demandes.daily_managers where id=me.id) then raise insufficient_privilege; end if;
  if not ((r.stage='hod' and me.id=r.hod and (r.department_id is not null or me.roles && array['manager','direction']))
   or (r.stage='coo' and me.id=r.coo and (r.department_id is not null or 'direction'=any(me.roles)))) then raise insufficient_privilege; end if;
  if op='return' and msg !~ '[^[:space:]]' then raise exception 'Reason required'; end if;
  r.stage:=case when op='return' then 'returned' when r.stage='hod' then 'coo' else 'approved' end;
 elsif op='cancel' and r.requester=me.id and r.stage in ('hod','coo','returned','approved','sending','running','confirmed') and msg ~ '[^[:space:]]' then
  r.stage:=case when r.stage in ('running','confirmed') then 'cancel_pending' else 'cancelled' end;
 elsif op in ('accept_cancel','deny_cancel') and focal and me.id<>r.requester and r.stage='cancel_pending' and msg ~ '[^[:space:]]' then
  r.stage:=case when op='accept_cancel' then 'cancelled'
   when exists(select from demandes.daily_events e where e.request_id=r.id and e.rev=r.rev-1 and e.snapshot->>'previous'='confirmed') then 'confirmed'
   else 'running' end;
  update demandes.work_orders set retry_at=now(),attempts=0,failed=false where request_id=r.id;
 elsif op='take' and focal and r.stage='approved' and me.id<>r.requester then
  perform demandes.prepare_order(r);
  if not exists(select from demandes.work_orders where request_id=r.id) then raise exception 'Configuration';end if;
  r.taken_by:=me.id; r.stage:='sending';
 elsif op='attendance' and r.stage='running' and (me.id=r.requester or focal) then
  day:=(body->>'day')::date; qty:=(body->>'present')::int;
  if (day between r.starts and least(current_date,r.ends) and qty between 0 and r.quantity) is not true then raise exception 'Attendance'; end if;
  r.attendance:=jsonb_set(r.attendance,array[to_char(day,'YYYY-MM-DD')],to_jsonb(qty));
  msg:=day::text||' · '||qty||' / '||r.quantity||' '||msg;
 elsif op='confirm' and me.id=r.requester and r.stage='running' and current_date>=r.ends
 and (select count(*) from jsonb_object_keys(r.attendance))=r.ends-r.starts+1 then
  r.stage:='confirmed';
 elsif op='close' and focal and r.requester<>me.id and r.stage='confirmed' then
  r.stage:='closed';
 else raise insufficient_privilege;
 end if;
 if r.rev=1 then insert into demandes.daily select r.*;
 else
  update demandes.daily set (hod,coo,names,job,department,department_id,quantity,starts,ends,shift,stage,rev,attendance,taken_by)=
  (r.hod,r.coo,r.names,r.job,r.department,r.department_id,r.quantity,r.starts,r.ends,r.shift,r.stage,r.rev,r.attendance,r.taken_by) where id=r.id;
 end if;
 if r.stage='approved' then
  perform demandes.prepare_order(r);
  if demandes.focal() is null or demandes.focal()=r.requester then
   insert into public.notifications(user_id,kind,payload)
   select p.id,'daily_request',jsonb_build_object('request_id',r.id,'rev',r.rev,'event','work_pending')
   from demandes.people p where 'drh'=any(p.roles) and exists(select from demandes.daily_config);
  end if;
 end if;
 if r.rev=1 then perform demandes.finish_draft('daily',r.id);end if;
 insert into demandes.daily_events(request_id,rev,actor,name,action,note,snapshot)
 values(r.id,r.rev,me.id,coalesce(me.name,''),op,msg,(to_jsonb(r)-'attendance')||jsonb_build_object('previous',previous));
 return to_jsonb(r.id);
end $$;
revoke all on function public.daily_requests(text,jsonb) from public,anon;
grant execute on function public.daily_requests(text,jsonb) to authenticated;

create or replace function public.fr_requests(op text, body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me demandes.people; r demandes.hr_requests; k text:=body->>'kind'; d jsonb:=body->'details';
 ids uuid[]; target uuid; n integer; note text:=nullif(trim(body->>'note'),'');
 trip_type text;
 person jsonb; passengers jsonb:='[]'; documents jsonb:='[]'; old_docs jsonb; passport text;
 traveler text; names text[]:='{}'; version integer:=1; secret text;
 admin boolean; hr boolean; mgr boolean; lo int; hi int; dep boolean;
begin
 select * into strict me from demandes.people where id=auth.uid();
 if public.mfa_ok() is not true then raise exception 'MFA'; end if;
 admin:='drh'=any(me.roles);
 hr:=me.roles && array['gestionnaire_rh','drh'];
 mgr:='manager'=any(me.roles) or exists(select from public.employees where manager_id=me.employee_id and archived_at is null);
 select value into strict lo from public.settings where key='voyage_min' and archived_at is null;
 select value into strict hi from public.settings where key='voyage_max' and archived_at is null;
 if lo<2 or hi>3 or lo>hi then raise exception 'Invalid quote limits'; end if;
 if op='list' then
 return jsonb_build_object('me',me.id,'admin',admin,'manager',mgr,'drafts',(select jsonb_object_agg(kind,content) from demandes.drafts where owner_id=me.id and kind in ('travel','extra')),'handler',me.handler,'hr',hr,
 'director','direction'=any(me.roles),'min',lo,'max',hi,
 'team',array(select jsonb_build_object('id',id,'name',first_names||' '||last_name) from public.employees
 where mgr and manager_id=me.employee_id and archived_at is null order by last_name),
 'staff',array(select jsonb_build_object('id',p.id,'name',p.name,'deputy',s.deputy,'enabled',s.enabled)
 from demandes.people p left join demandes.travel_staff s on s.id=p.id and s.archived_at is null
 where admin and p.employee_id is not null order by p.name),
 'agencies',array(select jsonb_build_object('id',id,'name',name,'email',email) from demandes.travel_agencies
 where (admin or me.handler) and archived_at is null order by name),
 'rows',array(select jsonb_build_object('id',x.id,'kind',x.kind,'stage',x.stage,'owner',x.owner_id,'name',p.full_name,
 'email',p.email,'supervisor',x.supervisor,'details',x.details,'winner',x.winner,'decision',x.decision,'date',x.created_at,
 'quotes',array(select jsonb_build_object('id',q.id,'name',a.name,'amount',q.amount,'terms',q.terms,
 'sent',m.sent_at,'attempts',m.attempts)
 from demandes.travel_quotes q join demandes.travel_agencies a on a.id=q.agency
 left join demandes.travel_mail m on m.quote_id=q.id and m.purchase=(x.stage in ('ordered','issued') and x.winner=q.id)
 where q.request_id=x.id and (me.handler or 'direction'=any(me.roles) or admin) order by q.amount),
 'history',array(select jsonb_build_object('actor',h.actor,'action',h.action,'note',h.note,'at',h.created_at)
 from demandes.request_history h where h.request_id=x.id order by h.created_at,h.id))
 from demandes.hr_requests x join public.profiles p on p.id=x.owner_id
 where x.archived_at is null and (body->>'focus' is null or x.id=(body->>'focus')::uuid) and (me.id in (x.owner_id,x.supervisor) or
 (x.kind='travel' and (admin or me.handler or 'direction'=any(me.roles)) and x.stage not in ('manager','returned','cancelled','rejected'))
 or (x.kind<>'travel' and hr)) order by x.created_at desc limit 30 offset greatest(0,coalesce((body->>'page')::int,0))*30));
 end if;
 if op='staff' and admin then
 lock table demandes.travel_staff in share row exclusive mode;
 target:=(body->>'id')::uuid;
 dep:=body->>'mode' in ('reserve','acting');
 if body->>'mode'='remove' then
 update demandes.travel_staff set archived_at=now(),enabled=false where id=target;
 else
 if not exists(select from demandes.people where id=target and employee_id is not null) then raise exception 'Staff'; end if;
 select value into strict n from public.settings where key=case when dep then 'voyage_interims' else 'voyage_titulaires' end and archived_at is null;
 if dep then n:=least(n,2); else n:=least(n,3); end if;
 if (select count(*) from demandes.travel_staff where deputy=dep and archived_at is null and id<>target)>=n then raise exception 'Quota'; end if;
 insert into demandes.travel_staff(id,deputy,enabled) values(target,dep,body->>'mode'<>'reserve')
 on conflict(id) do update set archived_at=null,deputy=excluded.deputy,enabled=excluded.enabled;
 end if;
 return 'true';
 elsif op='agency' and admin then
 if body->>'email' ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' and length(trim(body->>'name'))>0 then
 insert into demandes.travel_agencies(name,email) values(trim(body->>'name'),lower(body->>'email'))
 on conflict(email) do update set archived_at=null,name=excluded.name;
 return 'true';
 end if;
 elsif op='disable' and admin then
 update demandes.travel_agencies set archived_at=now() where id=(body->>'id')::uuid;
 return 'true';
 elsif op in ('create','resubmit') then
 if op='resubmit' then
  select * into strict r from demandes.hr_requests where id=(body->>'id')::uuid and archived_at is null for update;
  if k is distinct from 'travel' or r.kind<>'travel' or r.owner_id<>me.id or r.stage not in ('returned','rejected')
    or (body->>'version')::int is distinct from coalesce((r.details->>'version')::int,1) then raise insufficient_privilege; end if;
  version:=coalesce((r.details->>'version')::int,1)+1;
 end if;
 if (length(trim(d->>'reason'))>0 and (d->>'start')::date>=current_date) is not true then raise exception 'Date / motif'; end if;
 if k='travel' then
 select p.id into target from public.employees e join demandes.people p on p.employee_id=e.manager_id
 where e.id=me.employee_id and e.archived_at is null and p.id<>me.id;
 if target is null then raise exception 'NO_MANAGER'; end if;
 trip_type:=case when d ? 'tripType' then d->>'tripType'
                 when nullif(d->>'end','') is null then 'one_way' else 'round_trip' end;
 if trip_type is null or trip_type not in ('one_way','round_trip')
    or (trip_type='round_trip') <> (nullif(d->>'end','') is not null)
 then raise exception 'Trip type / return date'; end if;
 if (length(trim(d->>'origin'))>0 and length(trim(d->>'destination'))>0
 and isfinite((d->>'start')::date) and isfinite(coalesce(nullif(d->>'end','')::date,(d->>'start')::date))
 and coalesce(nullif(d->>'end','')::date,(d->>'start')::date)>=(d->>'start')::date) is not true then raise exception 'Itinerary'; end if;
 if jsonb_typeof(d->'beneficiaries') is distinct from 'array' or jsonb_array_length(d->'beneficiaries')=0 then raise exception 'Passengers'; end if;
 secret:=demandes.passport_key();
 if op='resubmit' then
  select demandes.decrypt_passports(cipher,secret) into old_docs from demandes.travel_documents where request_id=r.id;
 end if;
 for person in select value from jsonb_array_elements(d->'beneficiaries') loop
  traveler:=btrim(person->>'name');
  passport:=upper(btrim(person->>'passport'));
  if coalesce(passport,'')='' and op='resubmit' and (person->>'previous')::int>=0
   and r.details->'beneficiaries'->((person->>'previous')::int)->>'name'=traveler then
    passport:=old_docs->>((person->>'previous')::int);
  end if;
  if coalesce(traveler,'')='' or length(traveler)>200 or coalesce(passport,'') !~ '^[A-Z0-9-]{1,40}$'
    or documents ? passport then raise exception 'Passengers'; end if;
  passengers:=passengers||jsonb_build_array(jsonb_build_object('name',traveler));
  names:=array_append(names,traveler);
  documents:=documents||jsonb_build_array(passport);
 end loop;
 d:=jsonb_build_object('beneficiaries',passengers,'beneficiary',array_to_string(names,', '),
 'tripType',trip_type,'origin',d->>'origin','destination',d->>'destination','start',d->>'start','end',d->>'end',
 'comment',d->>'comment','reason',d->>'reason','version',version);
 elsif mgr and k='extra' then
 ids:=array(select distinct value::uuid from jsonb_array_elements_text(d->'team'));
 if cardinality(ids)=0 or (select count(*) from public.employees where id=any(ids) and manager_id=me.employee_id and archived_at is null)<>cardinality(ids)
 or ((d->>'hours')::numeric>0 and (d->>'hours')::numeric<=24) is not true then raise exception 'Team / hours'; end if;
 d:=d||jsonb_build_object('names',(select string_agg(first_names||' '||last_name,', ') from public.employees where id=any(ids)));
 elsif mgr and k='daily' then
 if ((d->>'quantity')::integer>0 and (d->>'days')::integer>0) is not true then raise exception 'Quantity / days'; end if;
 else raise exception 'Forbidden'; end if;
 if op='resubmit' then
 update demandes.hr_requests set details=d, supervisor=target,stage='manager' where id=r.id returning * into r;
 else
 insert into demandes.hr_requests(owner_id,supervisor,kind,details,stage)
 values(me.id,target,k,d,case when k='travel' then 'manager' else 'hr' end) returning * into r;
 end if;
 if k='travel' then
 insert into demandes.travel_documents(request_id,cipher) values(r.id,demandes.encrypt_passports(documents,secret))
 on conflict(request_id) do update set cipher=excluded.cipher;
 end if;
 if op='create' then perform demandes.finish_draft(k,r.id);end if;
 perform demandes.record_event(r,me.name,op,null);
 return to_jsonb(r.id);
 else
 select * into strict r from demandes.hr_requests where id=(body->>'id')::uuid and archived_at is null for update;
 if r.kind='travel' and op in ('cancel','approve','reject') and
 coalesce((body->>'version')::int,1)<>coalesce((r.details->>'version')::int,1) then raise insufficient_privilege; end if;
 if op='cancel' and r.owner_id=me.id and (
 (r.kind='travel' and r.stage in ('manager','returned','rejected','dispatch','quotes','awarded','ordered')) or
 (r.kind='extra' and r.stage in ('hr','approved'))) then
  if r.stage not in ('returned','rejected') and coalesce(note,'') !~ '[^[:space:]]' then raise exception 'Comment';end if;
  if exists(select from demandes.travel_mail m join demandes.travel_quotes q on q.id=m.quote_id where q.request_id=r.id and m.lease>now()) then raise exception 'In transit';end if;
  delete from demandes.travel_mail m using demandes.travel_quotes q where q.id=m.quote_id and q.request_id=r.id and m.sent_at is null;
  update demandes.hr_requests set stage='cancelled' where id=r.id returning * into r;
  delete from demandes.travel_documents where request_id=r.id;
  perform demandes.record_event(r,me.name,op,note);
  return 'true';
 end if;
 if op='passports' and me.handler and r.kind='travel' and r.owner_id<>me.id
 and r.stage in ('dispatch','quotes','awarded','ordered') then
  select demandes.decrypt_passports(cipher,demandes.passport_key()) into strict documents
   from demandes.travel_documents where request_id=r.id;
  insert into demandes.request_history(request_id,actor,action) values(r.id,me.name,'passports');
  return documents;
 end if;
 if op in ('passports','cancel') then raise insufficient_privilege; end if;
 if me.id=r.owner_id then raise exception 'Self approval'; end if;
 if ((r.stage='manager' and me.id=r.supervisor) or (r.stage='hr' and hr)) and op in ('approve','reject') then
 if op='reject' and (note is null or note !~ '[^[:space:]]') then raise exception 'Comment'; end if;
 r.stage:=case when op='reject' and r.kind='travel' then 'returned' when op='reject' then 'rejected' when r.kind='travel' then 'dispatch' else 'approved' end;
 elsif op='invite' and r.stage='dispatch' and me.handler then
 ids:=array(select distinct value::uuid from jsonb_array_elements_text(body->'agencies'));
 if cardinality(ids) not between lo and hi or (select count(*) from demandes.travel_agencies where id=any(ids) and archived_at is null)<>cardinality(ids) then raise exception 'Agencies'; end if;
 with q as (insert into demandes.travel_quotes(request_id,agency) select r.id,unnest(ids) returning id)
 insert into demandes.travel_mail(quote_id,purchase) select id,false from q;
 r.stage:='quotes';
 elsif op='award' and 'direction'=any(me.roles) and r.stage='quotes' and note is not null then
 select count(*) into n from demandes.travel_quotes where request_id=r.id and amount is not null;
 if n not between lo and hi then raise exception 'Offers'; end if;
 select id into strict target from demandes.travel_quotes where request_id=r.id and id=(body->>'quote')::uuid and amount is not null;
 r.winner:=target; r.stage:='awarded'; r.decision:=note;
 elsif op='renew' and me.handler and r.stage in ('quotes','ordered') then
 update demandes.travel_mail m set sent_at=null,lease=null,attempts=0,generation=gen_random_uuid(),issued_at=now()
 from demandes.travel_quotes q where q.id=m.quote_id and q.request_id=r.id and q.id=(body->>'quote')::uuid
 and (m.lease is null or m.lease<now()) and ((not m.purchase and q.amount is null and r.stage='quotes') or (m.purchase and q.id=r.winner and r.stage='ordered'));
 if not found then raise exception 'Closed'; end if;
 elsif op='order' and r.stage='awarded' and me.handler then
 insert into demandes.travel_mail(quote_id,purchase) values(r.winner,true);
 r.stage:='ordered';
 else raise exception 'Forbidden'; end if;
 update demandes.hr_requests set stage=r.stage,winner=r.winner,decision=r.decision where id=r.id;
 perform demandes.record_event(r,me.name,op,note);
 return 'true';
 end if;
 raise exception 'Forbidden';
end $$;
revoke all on function public.fr_requests(text,jsonb) from public,anon;
grant execute on function public.fr_requests(text,jsonb) to authenticated;

-- Appelées dans une seule transaction par le processus de confiance.
create or replace function demandes.next_order() returns jsonb language sql security definer set search_path=pg_catalog as $$
 select (to_jsonb(d)-'attendance')||jsonb_build_object('number',w.number,'rate',w.rate,'supplier',w.supplier,
 'email',w.email,'issued',w.issued,'pdf',encode(w.pdf,'base64'),'approvals',
 (select jsonb_agg(jsonb_build_array(e.name,e.happened) order by e.rev) from demandes.daily_events e
 where e.request_id=d.id and e.action in ('submit','approve') and e.rev>=(select max(s.rev) from demandes.daily_events s where s.action='submit' and s.request_id=d.id)))
 from demandes.daily d join demandes.work_orders w on w.request_id=d.id
 where w.retry_at<=now() and w.attempts<8 and ((d.stage='approved' and w.pdf is null)
 or (d.stage='sending' and w.sent is null) or (d.stage='cancelled' and w.sent is not null and w.cancellation_sent is null))
 order by w.retry_at,w.number limit 1 for update of d,w skip locked
$$;
create or replace function demandes.complete_order(rid uuid,document bytea,ok boolean) returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare r demandes.daily; act text;
begin
 select * into strict r from demandes.daily where id=rid for update;
 if not ok then
 update demandes.work_orders set failed=true,attempts=attempts+1,retry_at=now()+interval '5 minutes' where request_id=rid;
 return;
 end if;
 if r.stage not in ('approved','sending','cancelled') then raise exception 'Invalid stage';end if;
 if r.stage<>'cancelled' and document is null then raise exception 'PDF';end if;
 update demandes.work_orders set pdf=coalesce(pdf,document),failed=false,attempts=0,retry_at=now(),
 sent=case when r.stage='sending' then now() else sent end,
 cancellation_sent=case when r.stage='cancelled' then now() else cancellation_sent end where request_id=rid;
 if r.stage='approved' then return;end if;
 act:=case when r.stage='sending' then 'transmit' else 'cancel_sent' end;
 update demandes.daily set stage=case when stage='sending' then 'running' else stage end,rev=rev+1 where id=rid returning * into r;
 insert into demandes.daily_events(request_id,rev,actor,name,action,note,snapshot)
 values(r.id,r.rev,r.taken_by,'FabriRH',act,'',to_jsonb(r)-'attendance');
end $$;
revoke all on function demandes.next_order(),demandes.complete_order(uuid,bytea,boolean) from public,anon,authenticated;
commit;
