-- Après 17. Le schéma hcm doit rester hors des schémas exposés.
begin;
create schema if not exists hcm;
revoke all on schema hcm from public, anon, authenticated;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
set local search_path = public, extensions, pg_catalog;

-- Import création uniquement. RLS et contraintes des tables historiques conservées.
create or replace function public.hcm_import(batch jsonb) returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 p jsonb; c jsonb; emp uuid; cid uuid; prev uuid; last_end date;
 site text; first_site boolean; n int:=0; mat text;
begin
 if not coalesce(auth.uid() is not null and mfa_ok() and has_role(_user_id=>auth.uid(),_role=>'drh')
    and has_permission('import_export','import') and has_permission('employees','create'),false) then raise insufficient_privilege; end if;
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch) not between 1 and 500 then raise exception 'Lot invalide'; end if;
 perform pg_advisory_xact_lock(184005);
 for p in select value from jsonb_array_elements(batch) loop
   mat:=upper(trim(p->>'matricule'));
   if mat ~ '^[0-9]{1,4}$' then mat:=lpad(mat,4,'0'); end if;
   if nullif(mat,'') is null or nullif(trim(p->>'lastName'),'') is null
    or nullif(trim(p->>'firstNames'),'') is null or coalesce(jsonb_array_length(p->'contracts'),0)=0
    or exists(select from employees where upper(matricule)=mat)
    or ((p->>'inPost')::boolean=false and p->>'exitDate' is null)
    or ((p->>'inPost')::boolean=true and p->>'exitDate' is not null)
    then raise exception 'Identité, contrat ou sortie invalide, ou matricule existant'; end if;
   insert into employees(matricule,last_name,first_names,gender,birth_date)
    values(mat,p->>'lastName',p->>'firstNames',p->>'gender',(p->>'birthDate')::date) returning id into emp;
   if not exists(select from employees where id=emp and matricule=mat) then raise exception 'Matricule non conservé'; end if;
   first_site:=true;
   for site in select jsonb_array_elements_text(p->'sites') loop
     insert into employee_sites(employee_id,site_id,is_primary)
     values(emp,(select id from sites where lower(name)=lower(site) and archived_at is null),first_site);
     first_site:=false;
   end loop;
   insert into assignments(employee_id,start_date,org_unit_id,job_title_id,category_id,status)
    values(emp,(p->>'assignmentStart')::date,
      (select id from org_units where type='departement' and lower(name)=lower(p->>'department') and archived_at is null),
      (select id from job_titles where lower(name)=lower(p->>'jobTitle') and archived_at is null),
      (select id from categories where lower(code)=lower(p->>'category') and archived_at is null),
      (p->>'status')::employee_status);
   if exists(select from assignments where employee_id=emp and
     ((org_unit_id is null and p->>'department' is not null) or
      (job_title_id is null and p->>'jobTitle' is not null) or
      (category_id is null and p->>'category' is not null))) then raise exception 'Référentiel inconnu'; end if;
   prev:=null;
   for c in select value from jsonb_array_elements(p->'contracts') order by value->>'start' loop
     if (prev is not null and (last_end is null or last_end >= (c->>'start')::date))
        or (c->>'end')::date < (c->>'start')::date or (c->>'salary')::numeric<0
        or (c->>'type'='cdi' and c->>'end' is not null)
        then raise exception 'Contrat invalide'; end if;
     last_end:=(c->>'end')::date;
     insert into contracts(employee_id,type,start_date,end_date,duration_months,previous_contract_id)
       values(emp,(c->>'type')::contract_type,(c->>'start')::date,last_end,(c->>'durationMonths')::int,prev) returning id into cid;
     if c->>'salary' is not null then
       insert into compensation(employee_id,contract_id,effective_date,net_monthly_salary_fcfa)
        values(emp,cid,(c->>'start')::date,(c->>'salary')::numeric);
     end if;
     prev:=cid;
   end loop;
   if p->>'exitDate' is not null then
     insert into exits(employee_id,exit_date,reason_id) values(emp,(p->>'exitDate')::date,
      (select id from exit_reasons where lower(name)=lower(p->>'exitReason') and archived_at is null));
   end if;
   n:=n+1;
 end loop;
 return n;
end $$;

-- Versions immuables. Les anciennes versions ne sont jamais modifiées.
create table if not exists hcm.versions(
 id uuid not null, rev int not null, kind text not null, employee uuid references public.employees,
 body jsonb not null, state text not null, actor uuid not null, at_time timestamptz not null default clock_timestamp(),
 primary key(id,rev));
create index if not exists hcm_person on hcm.versions(employee,kind);
create or replace view hcm.latest as select distinct on(id) * from hcm.versions order by id,rev desc;
create table if not exists hcm.managers(
 employee uuid not null, manager uuid, at_time timestamptz default clock_timestamp(), actor uuid,
 seq bigint generated always as identity primary key);
create or replace function hcm.trace_manager() returns trigger language plpgsql security definer
 set search_path=pg_catalog as $$
begin
 if tg_op='INSERT' or old.manager_id is distinct from new.manager_id then
 insert into hcm.managers(employee,manager,actor) values(new.id,new.manager_id,auth.uid());
 end if;
 return new;
end $$;
insert into hcm.managers(employee,manager) select id,manager_id from employees e
 where not exists(select from hcm.managers m where m.employee=e.id);
drop trigger if exists hcm_manager on public.employees;
create trigger hcm_manager after insert or update of manager_id on public.employees
 for each row execute function hcm.trace_manager();

-- Index privé, alimenté uniquement par le traitement OCR interne.
create table if not exists hcm.ocr(document uuid primary key references public.documents, path text not null,
 content text not null, indexed_at timestamptz default now());
create index if not exists hcm_search on hcm.ocr using gin(to_tsvector('french',content));
create table if not exists hcm.deliveries(report uuid, month date, sent_at timestamptz default now(),primary key(report,month));

create or replace function hcm.allowed() returns boolean language sql stable set search_path=public,pg_temp as $$
 select coalesce(auth.uid() is not null and mfa_ok() and has_role(_user_id=>auth.uid(),_role=>'drh')
 and has_permission('employees','view') and has_permission('employees','edit'),false)
$$;
create or replace function hcm.resource(k text) returns text language sql immutable as $$
 select case when k in ('contact','dependent','social','expat') then 'sensitive_data'
  when k in ('bank','measure','report') then 'compensation'
  when k in ('contract','amendment','clause','rule') then 'contracts'
  when k in ('policy','share') then 'documents'
  when k in ('placement','delegation','scenario') then 'assignments'
  when k in ('group','company','cost','position') then 'referentials' end
$$;
-- Chiffrement bancaire par clé externe au schéma applicatif (Supabase Vault).
create or replace function hcm.bank_key() returns text language plpgsql set search_path=pg_catalog as $$
declare k text;
begin
 select decrypted_secret into strict k from vault.decrypted_secrets where name='hcm_bank_key';
 if length(k)<32 then raise exception 'Clé absente'; end if;
 return k;
end $$;

create or replace function hcm.full_access(resource_name text, operation text) returns boolean
language sql stable set search_path=public,pg_temp as $$
 select exists(select from get_my_permissions() where resource=resource_name and action=operation and scope='all')
$$;

create or replace function public.hcm_action(cmd text, arg jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,extensions,pg_temp as $$
declare
 u uuid:=auth.uid(); me uuid:=public.my_employee_id(); e uuid:=(arg->>'employee')::uuid;
 k text:=arg->>'kind'; b jsonb:=arg->'body'; rid uuid:=(arg->>'id')::uuid;
 v hcm.versions; st text:='active'; r text; res jsonb; item record; dest uuid;
begin
 if u is null or not coalesce(mfa_ok(),false) then raise insufficient_privilege; end if;
 if cmd='mine' then
   select jsonb_agg(to_jsonb(x)) into res from hcm.latest x where x.employee=me
    and ((x.kind in ('contract','amendment') and x.state in ('approved','signed') and has_permission_on('contracts','view',me))
    or (x.kind='share' and x.state='active' and has_permission_on('documents','view',me)
     and exists(select from documents d where d.id=(x.body->>'document')::uuid and d.employee_id=me and d.archived_at is null
       and not is_confidential_document_type(d.document_type_id))));
   return coalesce(res,'[]');
 end if;
 if cmd='sign' then
   perform pg_advisory_xact_lock(hashtext(rid::text));
   select * into strict v from hcm.latest where id=rid;
   if not coalesce(v.employee=me and v.kind in ('contract','amendment') and v.state='approved'
    and v.rev=(arg->>'rev')::int and arg->>'consent'='yes' and has_permission_on('contracts','view',me)
    and exists(select from contracts where id=(v.body->>'contract')::uuid and employee_id=me and archived_at is null),false)
    then raise insufficient_privilege; end if;
   insert into hcm.versions values(rid,v.rev+1,v.kind,me,v.body||jsonb_build_object('sha256',
      encode(sha256(convert_to(v.body::text,'UTF8')),'hex')),'signed',u,default);
   return 'true';
 end if;
 if not (hcm.allowed() and hcm.full_access('employees','view') and hcm.full_access('employees','edit')) then raise insufficient_privilege; end if;
 if e is not null and not exists(select from employees where id=e and archived_at is null) then raise insufficient_privilege; end if;
 if cmd='legacy' and e is not null and hcm.full_access('sensitive_data','view') then
   return (select coalesce(jsonb_agg(jsonb_build_object('name',emergency_contact_name,'relation',emergency_contact_relation,'phone',emergency_contact_phone)),'[]')
    from employee_sensitive where employee_id=e and archived_at is null and emergency_contact_name is not null);
 end if;
 if cmd in ('list','history','journal') then
   select jsonb_agg(to_jsonb(x) - 'body' || jsonb_build_object('body',case when x.kind='bank' then x.body-'cipher' else x.body end)
    order by x.at_time desc) into res from hcm.versions x
    where (x.employee is null or x.employee=e)
    and (case when cmd='history' then x.id=rid when cmd='journal' then x.kind=k else x.state<>'archived' and
      not exists(select from hcm.versions z where z.id=x.id and z.rev>x.rev) end)
    and hcm.full_access(hcm.resource(x.kind),'view') and (x.kind<>'report' or x.actor=u);
   return coalesce(res,'[]');
 elsif cmd='org' then
   return (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from
     (select distinct on(employee) employee,manager from hcm.managers
      where at_time < (arg->>'date')::date+1 order by employee,at_time desc,seq desc)t);
 elsif cmd='classes' and hcm.full_access('documents','view') then
   return (select coalesce(jsonb_agg(jsonb_build_object('document',d.id,'label',p.body->>'name')),'[]')
     from documents d left join hcm.ocr o on d.id=o.document and d.storage_path=o.path
     join hcm.latest p on p.kind='policy' and p.state='active'
      and strpos(lower(d.file_name||' '||coalesce(o.content,'')),lower(p.body->>'term'))>0
     where d.employee_id=e and d.archived_at is null and not is_confidential_document_type(d.document_type_id));
 elsif cmd='find' and hcm.full_access('documents','view') then
   return (select coalesce(jsonb_agg(jsonb_build_object('document',d.id,'excerpt',
     ts_headline('french',left(o.content,100000),plainto_tsquery('french',arg->>'q')))),'[]')
     from hcm.ocr o join documents d on d.id=o.document and d.storage_path=o.path
     where d.employee_id=e and d.archived_at is null and not is_confidential_document_type(d.document_type_id)
     and to_tsvector('french',o.content) @@ plainto_tsquery('french',arg->>'q'));
 elsif cmd='staff' and hcm.full_access('assignments','view') then
   return (select coalesce(jsonb_agg(jsonb_build_object('employee',x.employee,'position',x.body->>'position')),'[]')
    from hcm.latest x join v_employee_current a on a.employee_id=x.employee and a.is_active
    where x.kind='placement' and x.state='active');
 end if;
 r:=hcm.resource(k);
 if r is null or not hcm.full_access(r,'view') then raise insufficient_privilege; end if;
 if rid is not null then
   perform pg_advisory_xact_lock(hashtext(rid::text));
   select * into strict v from hcm.latest where id=rid;
   if v.rev is distinct from (arg->>'rev')::int or v.kind<>k or v.employee is distinct from e
    or v.state='archived' or (k='report' and v.actor<>u) then raise exception 'Version incompatible'; end if;
   if cmd='reveal' and k='bank' and auth.jwt()->>'aal'='aal2' then
     insert into hcm.versions values(rid,v.rev+1,k,e,v.body,'consulted',u,default);
     return to_jsonb(pgp_sym_decrypt(decode(v.body->>'cipher','base64'),hcm.bank_key()));
   end if;
 elsif cmd<>'save' then raise insufficient_privilege;
 end if;
 if not (hcm.full_access(r,'edit') or (k in ('share','policy') and hcm.full_access('documents','create'))) then raise insufficient_privilege; end if;
 if (k in ('contact','dependent','social','bank','expat','placement','scenario','delegation','contract','amendment','share'))<>(e is not null)
 then raise exception 'Périmètre incorrect'; end if;
 if cmd='archive' and exists(select from hcm.latest l where l.state='active' and l.body->>k=rid::text)
    then raise exception 'Élément encore utilisé'; end if;
 if cmd='archive' and v.state not in ('signed','approved') then st:='archived'; b:=v.body;
 elsif cmd='approve' and v.state='pending' and u<>v.actor and e is distinct from me then
   st:='approved'; b:=v.body;
 elsif cmd='reject' and v.state='pending' then st:='rejected'; b:=v.body;
 elsif cmd='save' and (rid is null or v.state in ('active','consulted','rejected')) then
   if jsonb_typeof(b) is distinct from 'object' or nullif(trim(b->>'name'),'') is null or length(b::text)>100000
     then raise exception 'Fiche invalide'; end if;
   if (b->>'end')::date < (b->>'start')::date then raise exception 'Dates inversées'; end if;
   if k='measure' and (coalesce((b->>'lost')::numeric,0)>(b->>'hours')::numeric
     or least((b->>'hours')::numeric,(b->>'lost')::numeric,(b->>'output')::numeric,
        (b->>'budget')::numeric,(b->>'actual')::numeric,(b->>'hiring')::numeric,(b->>'training')::numeric)<0
     or (b->>'date')::date is null) then raise exception 'Mesure invalide'; end if;
   if k in ('policy','rule') and nullif(trim(b->>'term'),'') is null then raise exception 'Règle vide'; end if;
   if k='policy' and (not exists(select from document_types where id=(b->>'type')::uuid and archived_at is null)
     or coalesce((b->>'months')::int,0)<1) then raise exception 'Type ou conservation invalide'; end if;
   if k='position' and coalesce((b->>'target')::int,-1)<0 then raise exception 'Effectif invalide'; end if;
   if k='bank' then
     if auth.jwt()->>'aal' is distinct from 'aal2' or coalesce(b->>'account','') !~ '^[A-Za-z0-9 -]{10,40}$' then raise insufficient_privilege; end if;
     b:=jsonb_build_object('name',b->>'name','last4',right(b->>'account',4),'cipher',
       encode(pgp_sym_encrypt(b->>'account',hcm.bank_key()),'base64'));
   elsif k in ('contract','amendment') then
     if not exists(select from contracts where employee_id=e and id=(b->>'contract')::uuid and archived_at is null)
        or nullif(trim(b->>'text'),'') is null then raise exception 'Contrat ou texte absent'; end if;
     if exists(select from hcm.latest f where f.kind='rule' and f.state='active'
       and strpos(lower(b->>'text'),lower(f.body->>'term'))=0) then raise exception 'Clause obligatoire absente'; end if;
     b:=b-'sha256'; st:='pending';
   elsif k='share' then
     select jsonb_build_object('name',d.file_name,'document',d.id) into strict b from documents d
       where d.employee_id=e and d.id=(b->>'document')::uuid and d.archived_at is null
       and not is_confidential_document_type(d.document_type_id);
   elsif k in ('scenario','delegation') then
     dest:=(b->>'manager')::uuid;
     if dest=e or not exists(select from employees where id=dest and archived_at is null)
       then raise exception 'Responsable invalide'; end if;
     if k='delegation' then
       perform pg_advisory_xact_lock(hashtext(e::text));
       if b->>'start' is null or b->>'end' is null or exists(select from hcm.latest l
        where l.employee=e and l.kind='delegation' and l.state='active' and l.id is distinct from rid
        and daterange((b->>'start')::date,(b->>'end')::date,'[]') &&
         daterange((l.body->>'start')::date,(l.body->>'end')::date,'[]')) then raise exception 'Chevauchement de délégation'; end if;
     end if;
     if k='scenario' and exists(with recursive chain as (
       select id,manager_id from employees where id=dest union
       select a.id,a.manager_id from employees a join chain c on c.manager_id=a.id)
       select from chain where id=e) then raise exception 'Cycle hiérarchique'; end if;
   elsif k='placement' then
     perform pg_advisory_xact_lock(hashtext(e::text));
     if exists(select from hcm.latest where employee=e and kind=k and state='active' and id is distinct from rid)
       then raise exception 'Modifier le poste existant'; end if;
   end if;
   for item in select * from (values('company','group'),('cost','company'),('position','cost'),('placement','position')) t(child,parent)
    where child=k loop
    if not exists(select from hcm.latest where id=(b->>item.parent)::uuid and kind=item.parent and state='active')
      then raise exception 'Parent absent'; end if;
   end loop;
 else raise insufficient_privilege;
 end if;
 insert into hcm.versions values(coalesce(rid,gen_random_uuid()),coalesce(v.rev,0)+1,k,e,b,st,u,default);
 return 'true';
end $$;


-- Période inclusive. La masse salariale est une photographie des salaires nets contractuels.
create or replace function hcm.metrics(d1 date,d2 date,team text) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
with people as (
 select e.id from employees e where e.archived_at is null and (team='' or exists(
 select from assignments a join org_units o on o.id=a.org_unit_id
 where a.employee_id=e.id and a.archived_at is null and a.start_date<=d2
 and coalesce(a.end_date,'infinity')>=d2 and lower(o.name)=lower(team)))),
snap as (select distinct p.id,d.day from people p cross join (select d1 as day union select d2) d
 join contracts c on c.employee_id=p.id and c.archived_at is null and c.start_date<=d.day
 and least(coalesce(c.terminated_on,'infinity'),coalesce(c.end_date,'infinity'))>=d.day
 where not exists(select from exits x where x.employee_id=p.id and x.archived_at is null
 and x.exit_date between c.start_date and d.day)),
staff as (select count(*) filter(where day=d1) as a,count(*) filter(where day=d2) as z from snap),
leavers as (select count(*) n from exits x join people p on p.id=x.employee_id
 where x.archived_at is null and x.exit_date between d1 and d2),
wages as (select sum(w.net_monthly_salary_fcfa) pay,count(w.net_monthly_salary_fcfa) known
 from snap s left join lateral (select net_monthly_salary_fcfa from compensation
 where employee_id=s.id and archived_at is null and effective_date<=d2 order by effective_date desc,created_at desc limit 1) w on true where s.day=d2),
inputs as (select sum((body->>'lost')::numeric) lost,sum((body->>'hours')::numeric) hours,
 sum((body->>'output')::numeric) production,sum((body->>'hiring')::numeric) hiring,
 sum((body->>'training')::numeric) training,sum((body->>'budget')::numeric) budget,
 sum((body->>'actual')::numeric) actual from hcm.latest where kind='measure' and state='active'
 and (body->>'date')::date between d1 and d2 and (team='' or lower(body->>'name')=lower(team)))
select jsonb_build_object('headcount',z,'turnover',round(200.0*n/nullif(a+z,0),2),
 'absence',round(100*lost/nullif(hours,0),2),'productivity',round(production/nullif(hours-lost,0),2),
 'payroll',case when known=z then pay end,'average',case when known=z then round(pay/nullif(z,0)) end,
 'missing',z-known,'hiring',hiring,'training',training,'budget',budget,'actual',actual,'variance',actual-budget)
 from staff,leavers,wages,inputs
$$;
create or replace function public.hcm_metrics(d1 date,d2 date,team text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if not (hcm.allowed() and hcm.full_access('employees','view') and hcm.full_access('compensation','view')
 and hcm.full_access('contracts','view') and hcm.full_access('dashboards','view')
 and hcm.full_access('assignments','view')) or d1>d2 then raise insufficient_privilege; end if;
 return hcm.metrics(d1,d2,team);
end $$;
revoke all on all tables in schema hcm from public,anon,authenticated;
revoke all on all functions in schema hcm from public,anon,authenticated;
revoke all on function public.hcm_action(text,jsonb), public.hcm_import(jsonb), public.hcm_metrics(date,date,text) from public,anon;
grant execute on function public.hcm_action(text,jsonb), public.hcm_import(jsonb), public.hcm_metrics(date,date,text) to authenticated;
commit;
