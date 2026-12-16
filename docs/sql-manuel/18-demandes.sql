-- 18 : circuits internes et comptes partenaires isolés de l'annuaire RH
begin;
create schema if not exists demandes;
revoke all on schema demandes from public, anon, authenticated;

alter table public.settings drop constraint if exists settings_unit_check;
alter table public.settings add constraint settings_unit_check check(unit in ('ans','mois','jours','minutes','booléen','nombre'));
insert into public.settings(key,label,value,unit) values
 ('voyage_titulaires','Gestionnaires voyages',3,'nombre'),
 ('voyage_interims','Intérimaires voyages',2,'nombre'),
 ('voyage_min','Minimum offres',2,'nombre'),
 ('voyage_max','Maximum agences',3,'nombre')
on conflict do nothing;

create table if not exists demandes.travel_staff(
 id uuid primary key references public.profiles, deputy boolean not null, enabled boolean not null);
create table if not exists demandes.travel_agencies(
 id uuid primary key default gen_random_uuid(), name text not null, email text not null unique);
create table if not exists demandes.hr_requests(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles,
 supervisor uuid references public.profiles, kind text not null, stage text not null,
 details jsonb not null, winner uuid, decision text);
create table if not exists demandes.travel_quotes(
 id uuid primary key default gen_random_uuid(), request_id uuid not null references demandes.hr_requests,
 agency uuid not null references demandes.travel_agencies, amount bigint check(amount>0),
 terms text, unique(request_id,agency));
create table if not exists demandes.request_history(
 id uuid primary key default gen_random_uuid(), request_id uuid not null references demandes.hr_requests,
 actor text not null, action text not null, note text);
create table if not exists demandes.travel_mail(
 id uuid primary key default gen_random_uuid(), quote_id uuid not null references demandes.travel_quotes,
 purchase boolean not null, sent_at timestamptz, lease timestamptz, attempts integer default 0, generation uuid default gen_random_uuid(), issued_at timestamptz default now(),
 unique(quote_id,purchase));

do $$
declare t text;
begin
 foreach t in array array['travel_staff','travel_agencies','hr_requests','travel_quotes','request_history','travel_mail'] loop
 execute format('alter table demandes.%I add column if not exists created_at timestamptz default now(),
 add column if not exists updated_at timestamptz default now(), add column if not exists archived_at timestamptz,
 add column if not exists created_by uuid, add column if not exists updated_by uuid, enable row level security',t);
 execute format('create or replace trigger stamp before insert or update on demandes.%I for each row execute function public.set_audit_columns()',t);
 execute format('create or replace trigger audit after insert or update on demandes.%I for each row execute function public.log_audit()',t);
 end loop;
end $$;
create index if not exists history_by_request on demandes.request_history(request_id,created_at);
create index if not exists request_by_owner on demandes.hr_requests(owner_id,created_at);
create index if not exists request_by_manager on demandes.hr_requests(supervisor);

create or replace view demandes.people as
 select p.id,p.full_name as name,p.employee_id,u.roles,coalesce(s.enabled,false) as handler
 from public.profiles p join lateral (select array_agg(ur.role::text) roles from public.user_roles ur
 where ur.user_id=p.id and ur.archived_at is null) u on u.roles is not null
 left join demandes.travel_staff s on s.id=p.id and s.archived_at is null
 where p.archived_at is null;

create or replace function demandes.record_event(r demandes.hr_requests,actor_name text,act text,msg text)
returns void language plpgsql set search_path='' as $$
declare ev uuid;
begin
 insert into demandes.request_history(request_id,actor,action,note)
 values(r.id,actor_name,act,msg) returning id into ev;
 insert into public.notifications(user_id,kind,payload,dedupe_key)
 select p.id,'hr_request',jsonb_build_object('request_id',r.id,'title',
 case r.kind when 'travel' then 'Voyage / Travel' when 'extra' then 'Heures supplémentaires / Overtime' else 'Journaliers / Daily workers' end,
 'message',left(r.id::text,8)||' · '||case act
 when 'create' then 'À valider / Pending approval' when 'approve' then 'Approuvée / Approved'
 when 'invite' then 'Consultation envoyée / Agencies invited' when 'quote' then 'Offre reçue / Quote received'
 when 'award' then 'Offre retenue / Quote selected' when 'order' then 'Achat en file / Order queued'
 when 'open' then 'Connexion / Sign-in' when 'renew' then 'Relance / Reminder' when 'issued' then 'Billet émis / Ticket issued' when 'sent' then 'Courriel transmis / Email sent' when 'failed' then 'Échec courriel / Email failed'
 else 'Refusée / Rejected' end),ev::text
 from demandes.people p where p.id is distinct from auth.uid() and (
 (p.id=r.owner_id and act not in ('sent','failed','quote')) or
 (r.stage='manager' and p.id=r.supervisor) or
 (r.stage='hr' and p.roles && array['admin_rh','gestionnaire_rh','drh']) or
 (r.kind='travel' and p.handler and r.stage<>'manager') or
 (r.stage='quotes' and 'direction'=any(p.roles) and act='quote'));
end $$;

create or replace function public.fr_requests(op text, body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me demandes.people; r demandes.hr_requests; k text:=body->>'kind'; d jsonb:=body->'details';
 ids uuid[]; target uuid; n integer; note text:=nullif(trim(body->>'note'),'');
 admin boolean; hr boolean; mgr boolean; lo int; hi int; dep boolean;
begin
 select * into strict me from demandes.people where id=auth.uid();
 if public.mfa_ok() is not true then raise exception 'MFA'; end if;
 admin:='admin_rh'=any(me.roles);
 hr:=me.roles && array['admin_rh','gestionnaire_rh','drh'];
 mgr:='manager'=any(me.roles) or exists(select from public.employees where manager_id=me.employee_id and archived_at is null);
 select value into strict lo from public.settings where key='voyage_min' and archived_at is null;
 select value into strict hi from public.settings where key='voyage_max' and archived_at is null;
 if lo<2 or hi>3 or lo>hi then raise exception 'Invalid quote limits'; end if;
 if op='list' then
 return jsonb_build_object('me',me.id,'admin',admin,'manager',mgr,'handler',me.handler,'hr',hr,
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
 from demandes.request_history h where h.request_id=x.id order by h.created_at))
 from demandes.hr_requests x join public.profiles p on p.id=x.owner_id
 where x.archived_at is null and (body->>'focus' is null or x.id=(body->>'focus')::uuid) and (me.id in (x.owner_id,x.supervisor) or
 (x.kind='travel' and (admin or me.handler or 'direction'=any(me.roles)) and x.stage<>'manager')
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
 elsif op='create' then
 if (length(trim(d->>'reason'))>0 and (d->>'start')::date>=current_date) is not true then raise exception 'Date / motif'; end if;
 if k='travel' then
 select p.id into target from public.employees e join demandes.people p on p.employee_id=e.manager_id
 where e.id=me.employee_id and e.archived_at is null and p.id<>me.id;
 if target is null then raise exception 'NO_MANAGER'; end if;
 if (length(trim(d->>'beneficiary'))>0 and length(trim(d->>'phone'))>0 and length(trim(d->>'country'))>0 and length(trim(d->>'origin'))>0 and length(trim(d->>'destination'))>0
 and coalesce(nullif(d->>'end','')::date,(d->>'start')::date)>=(d->>'start')::date) is not true then raise exception 'Itinerary'; end if;
 elsif mgr and k='extra' then
 ids:=array(select distinct value::uuid from jsonb_array_elements_text(d->'team'));
 if cardinality(ids)=0 or (select count(*) from public.employees where id=any(ids) and manager_id=me.employee_id and archived_at is null)<>cardinality(ids)
 or ((d->>'hours')::numeric>0 and (d->>'hours')::numeric<=24) is not true then raise exception 'Team / hours'; end if;
 d:=d||jsonb_build_object('names',(select string_agg(first_names||' '||last_name,', ') from public.employees where id=any(ids)));
 elsif mgr and k='daily' then
 if ((d->>'quantity')::integer>0 and (d->>'days')::integer>0) is not true then raise exception 'Quantity / days'; end if;
 else raise exception 'Forbidden'; end if;
 insert into demandes.hr_requests(owner_id,supervisor,kind,details,stage)
 values(me.id,target,k,d,case when k='travel' then 'manager' else 'hr' end) returning * into r;
 perform demandes.record_event(r,me.name,op,null);
 return to_jsonb(r.id);
 else
 select * into strict r from demandes.hr_requests where id=(body->>'id')::uuid for update;
 if me.id=r.owner_id then raise exception 'Self approval'; end if;
 if ((r.stage='manager' and me.id=r.supervisor) or (r.stage='hr' and hr)) and op in ('approve','reject') then
 if op='reject' and note is null then raise exception 'Comment'; end if;
 r.stage:=case when op='reject' then 'rejected' when r.kind='travel' then 'dispatch' else 'approved' end;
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

-- API partenaire réservée au serveur. L'identité provient du lien signé, jamais du formulaire.
create or replace function public.fr_partner(op text, body jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m demandes.travel_mail; a demandes.travel_agencies; q demandes.travel_quotes;
 r demandes.hr_requests; summary jsonb;
begin
 if op='claim' then
 select t.* into m from demandes.travel_mail t join demandes.travel_quotes b on b.id=t.quote_id
 join demandes.travel_agencies c on c.id=b.agency and c.archived_at is null
 join demandes.hr_requests x on x.id=b.request_id
 where t.sent_at is null and (t.lease is null or t.lease<now()) and (t.purchase or x.stage='quotes')
 order by t.attempts,t.created_at limit 1 for update of t skip locked;
 if not found then return null; end if;
 update demandes.travel_mail set lease=now()+interval '5 minutes',attempts=attempts+1 where id=m.id;
 else
 select * into strict m from demandes.travel_mail where generation=(body->>'mail')::uuid;
 end if;
 select * into strict r from demandes.hr_requests where id=(select request_id from demandes.travel_quotes where id=m.quote_id) for update;
 select * into strict q from demandes.travel_quotes where id=m.quote_id;
 select * into strict a from demandes.travel_agencies where id=q.agency and archived_at is null;
 summary:=jsonb_build_object('ref',left(r.id::text,8),'origin',r.details->>'origin','destination',r.details->>'destination',
 'start',r.details->>'start','end',r.details->>'end','name',a.name,'amount',q.amount,'terms',q.terms,'purchase',m.purchase);
 if m.purchase then summary:=summary||jsonb_build_object('beneficiary',r.details->>'beneficiary'); end if;
 if op='claim' then
 return summary||jsonb_build_object('mail',m.generation,'email',a.email,'issued',extract(epoch from m.issued_at)::bigint);
 elsif op in ('sent','failed') then
 update demandes.travel_mail set sent_at=case when op='sent' then now() end,
 lease=now()+interval '30 minutes' where id=m.id and generation=m.generation and sent_at is null;
 if found then perform demandes.record_event(r,'FabriRH',op,a.name); end if;
 elsif op='open' then
 perform demandes.record_event(r,a.name,'open',null);
 return summary||jsonb_build_object('issued',r.stage='issued','closed',r.stage<>'quotes' or q.amount is not null);
 elsif op='issued' and m.purchase and r.winner=q.id and r.stage='ordered'
 and (body->>'date')::date between m.created_at::date and current_date then
 update demandes.hr_requests set stage='issued' where id=r.id returning * into r;
 perform demandes.record_event(r,a.name,'issued',(body->>'date')||' · '||left(coalesce(body->>'comment',''),500));
 elsif op='quote' and not m.purchase and r.stage='quotes' and q.amount is null
 and length(trim(body->>'terms')) between 1 and 3000 and (body->>'amount')::bigint>0 then
 update demandes.travel_quotes set amount=(body->>'amount')::bigint,terms=trim(body->>'terms') where id=q.id;
 perform demandes.record_event(r,a.name,'quote',null);
 else raise exception 'Closed'; end if;
 return 'true';
end $$;
revoke all on function public.fr_partner(text,jsonb) from public,anon,authenticated;
grant execute on function public.fr_partner(text,jsonb) to service_role;
commit;
