begin;
create schema vault;
create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values('travel_passport_key',repeat('s',32));
insert into auth.users(id,email) select ('30000000-0000-4000-8000-00000000000'||n)::uuid,'trip'||n||'@example.test' from generate_series(1,4)n;
update employees set manager_id=(select employee_id from profiles where email='trip2@example.test')
 where id=(select employee_id from profiles where email='trip3@example.test');
update employees set first_names='TestVoyage', last_name='Exemple' where id=(select employee_id from profiles where email='trip4@example.test');
create function pg_temp.trip_login(n int) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub','30000000-0000-4000-8000-00000000000'||n,'role','authenticated','aal','aal2')::text,true)
$$;
select set_config('test.trip_number',(select matricule from employees where first_names='TestVoyage'),true);
select pg_temp.trip_login(1);
update employees set archived_at=now() where id in (select employee_id from profiles where email in ('trip1@example.test','trip2@example.test'));
set local role authenticated;
do $$
begin
 perform pg_temp.trip_login(1);
 if not exists(select from travel_employee_names('TestVoyage') n where n='TestVoyage Exemple')
 or not exists(select from travel_employee_names('EXEMPLE') n where n='TestVoyage Exemple')
 or not exists(select from travel_employee_names(current_setting('test.trip_number')) n where n='TestVoyage Exemple')
 then raise exception 'HR search'; end if;
 perform pg_temp.trip_login(2);
 begin
  perform travel_employee_names(current_setting('test.trip_number'));
  raise exception 'Archived employee without global permission';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select pg_temp.trip_login(1);
update employees set archived_at=null where id in (select employee_id from profiles where email in ('trip1@example.test','trip2@example.test'));
set local role authenticated;
do $$
declare
 b jsonb:=jsonb_build_object('kind','travel','details',jsonb_build_object('start',current_date,'reason','Mission','origin','Dakar','destination','Bamako',
 'beneficiaries','[{"name":"Awa","passport":"SN12345"},{"name":"Issa","passport":"SN23456"}]'::jsonb));
 req jsonb; x jsonb; payload jsonb;
begin
 perform pg_temp.trip_login(1);
 perform fr_requests('staff','{"id":"30000000-0000-4000-8000-000000000004","mode":"regular"}');
 perform pg_temp.trip_login(3);
 if not exists(select from travel_employee_names('exemple testvoy') n where n='TestVoyage Exemple') or exists(select from travel_employee_names('%%')) then raise exception 'travel lookup'; end if;
 begin perform fr_requests('create',jsonb_set(b,'{details,beneficiaries}','[]'));raise exception 'empty';exception when raise_exception then if sqlerrm<>'Passengers' then raise; end if; end;
 begin
  perform fr_requests('create',jsonb_set(b,'{details,tripType}','"round_trip"'));
  raise exception 'missing return accepted';
 exception when raise_exception then if sqlerrm<>'Trip type / return date' then raise; end if; end;
 b:=jsonb_set(jsonb_set(b,'{details,tripType}','"round_trip"'),'{details,end}',to_jsonb(current_date));
 req:=fr_requests('create',b);
 payload:=jsonb_build_object('id',req,'version',1,'note','Modifier la date');
 x:=fr_requests('list','{}')#>'{rows,0}';
 assert x#>>'{details,tripType}'='round_trip';
 assert jsonb_array_length(x#>'{details,beneficiaries}')=2 and x::text not like '%SN12345%';
 perform pg_temp.trip_login(2);
 perform fr_requests('reject',payload);
 begin perform fr_requests('cancel',payload); raise exception 'wrong owner';exception when insufficient_privilege then null;end;
 perform pg_temp.trip_login(3);
 assert fr_requests('list','{}')#>>'{rows,0,stage}'='returned';
 b:=jsonb_set(b,'{details,beneficiaries}','[{"name":"Issa","previous":1},{"name":"Jean","passport":"SN34567"}]');
 assert fr_requests('resubmit',b||payload)=req;
 x:=fr_requests('list','{}')#>'{rows,0}';
 assert x->>'stage'='manager' and jsonb_array_length(x->'history')=3 and x::text like '%Modifier la date%';
 perform pg_temp.trip_login(2);
 begin perform fr_requests('approve',payload); raise exception 'stale';exception when insufficient_privilege then null;end;
 perform fr_requests('approve',payload||'{"version":2}');
 begin perform fr_requests('passports',payload);raise exception 'manager';exception when insufficient_privilege then null;end;
 perform pg_temp.trip_login(4);
 assert fr_requests('passports',payload)='["SN23456","SN34567"]';
 perform pg_temp.trip_login(3);
 req:=fr_requests('create',jsonb_set(b,'{details,beneficiaries}','[{"name":"Awa","passport":"SN777"}]'));
 payload:=payload||jsonb_build_object('id',req);
 perform pg_temp.trip_login(2);
 perform fr_requests('reject',payload);
 perform pg_temp.trip_login(3);
 perform fr_requests('cancel',payload);
 assert fr_requests('list',jsonb_build_object('focus',req))#>>'{rows,0,stage}'='cancelled';
 begin perform fr_requests('resubmit',b||payload);raise exception 'cancelled';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$
begin
 assert (select count(*) from demandes.travel_documents)=1;
 assert not exists(select from demandes.hr_requests where details::text like '%SN%');
end $$;
rollback;
