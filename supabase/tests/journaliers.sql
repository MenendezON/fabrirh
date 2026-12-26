-- Exclusivement sur la base jetable du banc hcm.mjs.
begin;
insert into auth.users(id,email) select ('10000000-0000-4000-8000-00000000000'||n)::uuid,'test'||n||'@example.test' from generate_series(1,5) n;
create function pg_temp.login(n int) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub','10000000-0000-4000-8000-00000000000'||n,'role','authenticated','aal','aal2')::text,true)
$$;
insert into user_roles(user_id,role) values
 ('10000000-0000-4000-8000-000000000001','manager'),
 ('10000000-0000-4000-8000-000000000002','superviseur'),
 ('10000000-0000-4000-8000-000000000004','manager');
insert into org_units(id,name,type) values
 ('20000000-0000-4000-8000-000000000001','Usine','direction'),
 ('20000000-0000-4000-8000-000000000002','Logistique','departement'),
 ('20000000-0000-4000-8000-000000000003','Transport','service'),
 ('20000000-0000-4000-8000-000000000004','Ancien','departement');
update org_units set archived_at=now() where name='Ancien';
update org_units set parent_id='20000000-0000-4000-8000-000000000001' where name='Logistique';
update org_units set parent_id='20000000-0000-4000-8000-000000000002' where name='Transport';
insert into assignments(employee_id,org_unit_id,start_date)
select employee_id,(case email when 'test5@example.test' then '20000000-0000-4000-8000-000000000001'
 when 'test4@example.test' then '20000000-0000-4000-8000-000000000003'
 else '20000000-0000-4000-8000-000000000003' end)::uuid,current_date from profiles where email<>'test5@example.test';
update employees set manager_id=(select employee_id from profiles where email='test4@example.test')
 where id=(select employee_id from profiles where email='test3@example.test');
update employees set manager_id=(select employee_id from profiles where email='test5@example.test')
 where id=(select employee_id from profiles where email='test4@example.test');
set local role authenticated;
do $$
declare b jsonb:='{"job":"Agent","quantity":2,"department_id":"20000000-0000-4000-8000-000000000002","starts":"2027-01-01","ends":"2027-01-02","shift":"morning","hod":"10000000-0000-4000-8000-000000000004","coo":"10000000-0000-4000-8000-000000000005"}';
 d jsonb;
begin
 perform pg_temp.login(3);
 begin perform daily_requests('submit',b); raise exception 'employee'; exception when insufficient_privilege then null; end;
 perform pg_temp.login(2);
 d:=daily_requests('list');
 assert jsonb_array_length(d->'departments')=1 and d#>>'{departments,0,name}'='Logistique';
 assert jsonb_array_length(d->'people')=2;
 assert d->'people' @> '[{"id":"10000000-0000-4000-8000-000000000005","unit":null},{"id":"10000000-0000-4000-8000-000000000004","unit":"Transport"}]';
 begin perform daily_requests('submit',b||'{"hod":"10000000-0000-4000-8000-000000000001"}'); raise exception 'manager without reports'; exception when insufficient_privilege then null; end;
 begin perform daily_requests('submit',b||'{"department_id":"20000000-0000-4000-8000-000000000004"}'); raise exception 'archived'; exception when insufficient_privilege then null; end;
 begin perform daily_requests('submit',b||'{"department_id":"20000000-0000-4000-8000-000000000001"}'); raise exception 'direction'; exception when insufficient_privilege then null; end;
 begin perform daily_requests('submit',b||'{"quantity":0}'); raise exception 'quantity'; exception when check_violation then null; end;
 begin perform daily_requests('submit',b||'{"ends":"2026-12-31"}'); raise exception 'invalid dates'; exception when check_violation then null; end;
 b:=b||'{"ends":"2027-01-01"}';
 b:=b||jsonb_build_object('id',daily_requests('submit',b));
 perform pg_temp.login(3);
 assert daily_requests('list')->'items'='[]';
 perform pg_temp.login(5);
 begin perform daily_requests('approve',b||'{"rev":1}'); raise exception 'early'; exception when insufficient_privilege then null; end;
 perform pg_temp.login(4);
 assert daily_requests('list')->>'create'='true';
 begin
  perform fr_requests('create',jsonb_build_object('kind','daily','details',jsonb_build_object('reason','test','start',current_date,'days',1,'quantity',2)));
  raise exception 'Ancien circuit actif';
 exception when raise_exception then
  if sqlerrm<>'Utiliser le circuit HOD / COO' then raise; end if;
 end;
 perform daily_requests('return',b||'{"rev":1,"note":"effectif"}');
 perform pg_temp.login(2);
 perform daily_requests('submit',b||'{"rev":2,"quantity":3}');
 perform pg_temp.login(4);
 begin perform daily_requests('approve',b||'{"rev":1}'); raise exception 'stale'; exception when insufficient_privilege then null; end;
 perform daily_requests('approve',b||'{"rev":3}');
 perform pg_temp.login(5);
 assert daily_requests('list')#>>'{items,0,stage}'='coo';
 perform daily_requests('return',b||'{"rev":4,"note":"shift"}');
 perform pg_temp.login(2);
 perform daily_requests('submit',b||'{"rev":5,"shift":"evening"}');
 assert daily_requests('list')#>>'{items,0,stage}'='hod';
 perform pg_temp.login(4);
 perform daily_requests('approve',b||'{"rev":6}');
 perform pg_temp.login(5);
 perform daily_requests('approve',b||'{"rev":7}');
 d:=daily_requests('list')#>'{items,0}';
 assert d->>'stage'='approved' and jsonb_array_length(d->'events')=8;
 assert d#>>'{events,0,note}' is not null and d#>>'{events,1,note}'='effectif' and d#>>'{events,4,note}'='shift';
 assert d#>>'{events,2,snapshot,quantity}'='3';
 perform pg_temp.login(2);
 b:=(b-'id')||jsonb_build_object('hod',b->'coo','coo',b->'hod');
 b:=b||jsonb_build_object('id',daily_requests('submit',b));
 perform pg_temp.login(5);
 perform daily_requests('approve',b||'{"rev":1}');
 perform pg_temp.login(4);
 perform daily_requests('approve',b||'{"rev":2}');
end $$;
reset role;
do $$
declare k uuid; audience text[];
begin
 select id into strict k from demandes.daily where rev=8;
 select array_agg(right(user_id::text,1)||':'||(payload->>'event') order by (payload->>'rev')::int,user_id)
 into audience from notifications where kind='daily_request' and payload->>'request_id'=k::text;
 assert audience=array[
 '2:submitted','4:hod_pending','2:hod_returned',
 '2:resubmitted','4:hod_pending','2:hod_approved','5:coo_pending',
 '2:coo_returned','2:resubmitted','4:hod_pending',
 '2:hod_approved','5:coo_pending','2:coo_approved'
 ],'Destinataires ou étapes incorrects';
 assert (select count(*) from notifications where kind='daily_request')=18;
 assert not exists(select from notifications where kind='daily_request' and (read_at is not null or payload ? 'note'));
end $$;
-- EXECUTION
-- Prise en charge et exécution sur la base jetable.
select pg_temp.login(1);
select request_tools('configure','{"lead":"10000000-0000-4000-8000-000000000003","backups":["10000000-0000-4000-8000-000000000001"],"supplier":"Fictif","email":"fictif@example.test","rate":12500}');
do $$
declare b jsonb:=jsonb_build_object('job','Agent','quantity',2,'department_id','20000000-0000-4000-8000-000000000002','starts',current_date,'ends',current_date,'shift','morning','hod','10000000-0000-4000-8000-000000000004','coo','10000000-0000-4000-8000-000000000005');
 id1 uuid; f text; j jsonb;
begin
 perform pg_temp.login(2);
 perform request_tools('draft','{"kind":"daily","data":{"job":"Agent"}}');
 assert daily_requests('list')#>>'{draft,job}'='Agent';
 f:=request_tools('reserve','{"kind":"daily","name":"liste.pdf"}')#>>'{}';
 assert request_file_allowed(f,true);
 for n in 1..4 loop perform request_tools('reserve','{"kind":"daily","name":"test.jpg"}');end loop;
 begin perform request_tools('reserve','{"kind":"daily","name":"six.pdf"}');raise exception 'sixth';exception when raise_exception then if sqlerrm<>'Files' then raise;end if;end;
 assert not has_function_privilege('authenticated','demandes.next_order()','EXECUTE');
 perform pg_temp.login(3);
 assert not request_file_allowed(f,false);
 assert daily_requests('list')#>>'{draft,job}' is null;
 perform pg_temp.login(2);
 id1:=(daily_requests('submit',b)#>>'{}')::uuid;
 assert daily_requests('list')#>>'{draft,job}' is null;
 assert not request_file_allowed(f,true);
 perform daily_requests('cancel',jsonb_build_object('id',id1,'rev',1,'note','Erreur'));
 assert (select stage='cancelled' from demandes.daily where id=id1);
 for i in 1..2 loop
 perform pg_temp.login(2);
 id1:=(daily_requests('submit',b)#>>'{}')::uuid;
 j:=jsonb_build_object('id',id1);
 perform pg_temp.login(4);
 perform daily_requests('approve',j||'{"rev":1}');
 perform pg_temp.login(5);
 perform daily_requests('approve',j||'{"rev":2}');
 assert (select rate=12500 from demandes.work_orders where request_id=id1);
 begin perform daily_requests('take',j||'{"rev":3}');raise exception 'wrong focal';exception when insufficient_privilege then null;end;
 perform pg_temp.login(3);
 assert (daily_requests('list')->>'focal')::boolean;
 perform demandes.complete_order(id1,'PDF'::bytea,true);
 perform daily_requests('take',j||'{"rev":3}');
 perform demandes.complete_order(id1,'PDF'::bytea,true);
 perform pg_temp.login(2);
 if i=1 then
 begin perform daily_requests('confirm',j||'{"rev":5}');raise exception 'missing attendance';exception when insufficient_privilege then null;end;
 perform daily_requests('attendance',j||jsonb_build_object('rev',5,'day',current_date,'present',1));
 perform daily_requests('confirm',j||'{"rev":6}');
 begin perform daily_requests('close',j||'{"rev":7}');raise exception 'self close';exception when insufficient_privilege then null;end;
 perform daily_requests('cancel',j||'{"rev":7,"note":"après service"}');
 perform pg_temp.login(3);
 perform daily_requests('deny_cancel',j||'{"rev":8,"note":"effectué"}');
 assert (select stage='confirmed' from demandes.daily where id=id1);
 perform daily_requests('close',j||'{"rev":9}');
 assert (select stage='closed' from demandes.daily where id=id1);
 else
 perform daily_requests('cancel',j||'{"rev":5,"note":"stop"}');
 assert (select stage='cancel_pending' from demandes.daily where id=id1);
 perform pg_temp.login(3);
 perform daily_requests('accept_cancel',j||'{"rev":6,"note":"ok"}');
 assert (select stage='cancelled' from demandes.daily where id=id1);
 perform demandes.complete_order(id1,null,true);
 end if;
 end loop;
 assert demandes.next_order() is not null;
end $$;
-- La sélection d'une unité ne confère pas de droit sans permission correspondante.
insert into user_scopes(user_id,org_unit_id) values
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
select pg_temp.login(2);
do $$
declare sub uuid; outside_unit uuid;
begin
 select employee_id into sub from profiles where email='test3@example.test';
 select employee_id into outside_unit from profiles where email='test5@example.test';
 assert not has_permission_on('employees','view',sub);
 insert into role_permissions(role_id,permission_id,scope)
 select r.id,p.id,'unit' from roles r,permissions p where r.code='superviseur' and p.resource='employees' and p.action='view';
 assert has_permission_on('employees','view',sub);
 assert not has_permission_on('employees','view',outside_unit);
end $$;
update profiles set archived_at=now() where email='test5@example.test';
do $$
begin
 assert daily_requests('list')->'people' @> '[{"id":null}]';
end $$;
rollback;
