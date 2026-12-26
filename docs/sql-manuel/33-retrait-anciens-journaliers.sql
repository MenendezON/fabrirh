-- Après 32. Retirer les anciens journaliers avant pagination et bloquer les décisions
-- par lien direct. Ne modifier ni les archives ni la fonction daily_requests.
begin;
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
 where x.archived_at is null and x.kind<>'daily' and (body->>'focus' is null or x.id=(body->>'focus')::uuid) and (me.id in (x.owner_id,x.supervisor) or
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
  select * into strict r from demandes.hr_requests where id=(body->>'id')::uuid and archived_at is null and kind<>'daily' for update;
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
 elsif k='daily' then raise exception 'Utiliser le circuit HOD / COO';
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
 select * into strict r from demandes.hr_requests where id=(body->>'id')::uuid and archived_at is null and kind<>'daily' for update;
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
commit;
