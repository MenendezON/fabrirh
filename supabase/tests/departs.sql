-- Exclusivement sur la base jetable du banc hcm.mjs.
begin;
insert into auth.users(id,email) select ('10000000-0000-4000-8000-00000000000'||n)::uuid,'test'||n||'@example.test' from generate_series(1,5) n;
insert into user_roles(user_id,role) values
 ('10000000-0000-4000-8000-000000000002','drh'),
 ('10000000-0000-4000-8000-000000000004','manager'),
 ('10000000-0000-4000-8000-000000000005','paie');
update employees set manager_id=(select employee_id from profiles where email='test4@example.test')
 where id=(select employee_id from profiles where email='test3@example.test');
insert into contracts(employee_id,type,start_date) select employee_id,'cdi',current_date-365 from profiles where email='test3@example.test';
create function pg_temp.login(n int) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub','10000000-0000-4000-8000-00000000000'||n,'role','authenticated','aal','aal2')::text,true)
$$;
set local role authenticated;
select pg_temp.login(1);
do $$
declare e uuid; d uuid; p jsonb;
begin
 select employee_id into strict e from profiles where email='test3@example.test';
 p:=jsonb_build_object('employee',e,'day',current_date-1,'employer','FMS','position','Test','months',36,'hired',current_date-365,'reason','Départ à la retraite','note','Test');
 begin perform departure_action('propose',p); raise exception 'retraite sans référence';
 exception when raise_exception then if sqlerrm='retraite sans référence' then raise; end if; end;
 d:=departure_action('propose',p||'{"pension":"REF"}');
 p:=jsonb_build_object('id',d,'ok',true,'note','Reçu');
 begin perform departure_action('approve',p); raise exception 'auto-approbation'; exception when raise_exception then if sqlerrm='auto-approbation' then raise; end if; end;
 perform pg_temp.login(2);
 perform departure_action('approve',p);
 begin
  insert into exits(employee_id,exit_date,reason_id) select e,current_date-1,id from exit_reasons where name='Démission';
  raise exception 'Sortie parallèle acceptée';
 exception when raise_exception then if sqlerrm<>'Sortie gérée par la procédure de départ' then raise; end if; end;
 perform departure_action('interview',p);
 perform pg_temp.login(3);
 assert departures()='[]';
 begin perform departure_action('it',p); raise exception 'quitus salarié'; exception when insufficient_privilege then null; end;
 perform pg_temp.login(4);
 assert not ((departures()->0) ? 'reason');
 perform departure_action('equipment',p);
 perform pg_temp.login(5);
 perform departure_action('pay',p||'{"amount":"12345"}');
 perform pg_temp.login(1);
 perform departure_action('it',p);
end $$;
reset role;
set local request.jwt.claims='{}';
do $$
begin
 assert hcm.apply_departures()=1;
 assert hcm.apply_departures()=0;
 assert (select count(*) from exits)=1;
 assert not exists(select from user_roles where user_id='10000000-0000-4000-8000-000000000003' and archived_at is null);
 assert (select terminated_on=current_date-1 from contracts);
end $$;
set local role authenticated;
select pg_temp.login(3);
do $$ begin assert my_employee_id() is null; end $$;
select pg_temp.login(2);
do $$
declare p jsonb:=jsonb_build_object('id',departures()->0->>'id','note','RH','ok',true);
begin
 begin perform departure_action('archive',p); raise exception 'archive prématurée'; exception when raise_exception then if sqlerrm='archive prématurée' then raise; end if; end;
 perform departure_action('hr',p);
 perform departure_action('archive',p);
 assert departures()->0->>'stage'='archived';
end $$;
-- Un départ futur n'est pas exécuté, un dossier annulé reste sans effet.
do $$
declare e uuid; d uuid; p jsonb;
begin
 select employee_id into e from profiles where email='test5@example.test';
 insert into contracts(employee_id,type,start_date) values(e,'cdi',current_date-30);
 p:=jsonb_build_object('employee',e,'day',current_date+5,'employer','FMS','position','Test','months',24,'hired',current_date-30,'reason','Démission','note','Préavis');
 d:=departure_action('propose',p);
 perform pg_temp.login(1);
 perform departure_action('approve',jsonb_build_object('id',d));
end $$;
reset role;
set local request.jwt.claims='{}';
do $$ begin assert hcm.apply_departures()=0; end $$;
set local role authenticated;
select pg_temp.login(2);
select departure_action('cancel',jsonb_build_object('id',departures()->0->>'id','note','Retrait'));
-- Un licenciement validé ne doit pas retirer les droits d'une réembauche.
do $$
declare e uuid; d uuid;
begin
 select employee_id into e from profiles where email='test5@example.test';
 d:=departure_action('propose',jsonb_build_object('employee',e,'day',current_date-3,'employer','FMS','position','Test','months',24,'hired',current_date-30,'reason','Licenciement','note','Décision'));
 perform pg_temp.login(1);
 perform departure_action('approve',jsonb_build_object('id',d));
end $$;
reset role;
set local request.jwt.claims='{}';
do $$
declare e uuid;
begin
 select employee_id into e from profiles where email='test5@example.test';
 update contracts set terminated_on=current_date-3 where employee_id=e;
 insert into contracts(employee_id,type,start_date) values(e,'cdi',current_date-1);
 assert hcm.apply_departures()=0;
 assert exists(select from hcm.departures where employee=e and stage='blocked');
 assert exists(select from user_roles where role='paie' and archived_at is null);
end $$;
rollback;
