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
insert into user_roles(user_id,role) values ('10000000-0000-4000-8000-000000000002','paie');
set local role authenticated;
do $$
declare
 b jsonb; a jsonb; rid uuid; k text;
begin
 perform pg_temp.login(1);
 perform public.overtime('settings','{"minutes":480,"holidays":[],"shifts":["Jour"]}');
 perform pg_temp.login(4);
 assert (public.overtime('list')->>'manager')::boolean;
 select value into strict a from jsonb_array_elements(public.overtime('staff','{"department":"20000000-0000-4000-8000-000000000002"}')) limit 1;
 k:=a->>'code';
 b:=jsonb_build_object('hod','10000000-0000-4000-8000-000000000005','department',a->>'dept','reason','Test','starts',current_date,'ends',current_date,
 'plan',jsonb_build_array(jsonb_build_object('id',a->>'id','start','08:00','end','12:00')));
 select b||jsonb_build_object('plan',(b->'plan')||jsonb_build_object('id',value->>'id','start','08:00','end','12:00')) into b
 from jsonb_array_elements(public.overtime('staff',b)) where value->>'id'<>a->>'id' limit 1;
 rid:=(public.overtime('create',b)#>>'{}')::uuid;
 b:=b||jsonb_build_object('id',rid,'rev',1);
 begin perform public.overtime('approve',b); raise exception 'self';exception when insufficient_privilege then null;end;
 perform pg_temp.login(5);
 perform public.overtime('return',b||'{"note":"motif"}');
 perform pg_temp.login(4);
 perform public.overtime('resubmit',b||'{"rev":2}');
 perform pg_temp.login(5);
 perform public.overtime('approve',b||'{"rev":3}');
end $$;
reset role;
-- Simuler une vacation terminée du samedi et le dimanche férié.
update demandes.hs set starts='2025-01-04',ends='2025-01-05';
update demandes.hs_config set holidays=array['2025-01-05'::date];
set local role authenticated;
do $$
declare b jsonb; r jsonb; k text; k2 text;
begin
 perform pg_temp.login(2);
 r:=public.overtime('list')#>'{rows,0}';k:=r#>>'{plan,0,code}';k2:=r#>>'{plan,1,code}';
 b:=jsonb_build_object('id',r->>'id','rev',4,'rows',jsonb_build_array(
 jsonb_build_object('code',k,'date','2025-01-04','start','08:00','end','18:00'),
 jsonb_build_object('code',k,'date','2025-01-05','start','09:00','end','12:00'),
 jsonb_build_object('code',k2,'date','2025-01-04','start','08:00','end','12:00'),
 jsonb_build_object('code',k2,'date','2025-01-05','start','ABS','end','ABS')));
 perform public.overtime('import',b);
 perform pg_temp.login(1);
 perform public.overtime('check',b||'{"rev":5}');
 perform pg_temp.login(2);
 perform public.overtime('settle',b||jsonb_build_object('rev',6,'rates',jsonb_build_object(k,15000,k2,7500),'amounts',jsonb_build_array(null,6800)));
 r:=public.overtime('list')#>'{rows,0}';
 assert r#>>'{settlement,2,amount}'='3750' and r#>>'{settlement,3,amount}'='0';
 assert r#>>'{settlement,0,amount}'='18750' and r#>>'{settlement,1,amount}'='6800' and r->>'stage'='closed';
 perform pg_temp.login(4);
 assert public.overtime('list')#>>'{rows,0,settlement}' is null;
end $$;
reset role;
rollback;
