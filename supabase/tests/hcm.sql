-- Banc isolé avec identités simulées.
begin;
create schema vault;
create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values('hcm_bank_key',repeat('x',32));
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','hr@example.test'),
 ('10000000-0000-4000-8000-000000000002','validator@example.test'),
 ('10000000-0000-4000-8000-000000000003','employee@example.test'),
 ('10000000-0000-4000-8000-000000000004','other@example.test');
insert into public.user_roles(user_id,role) values('10000000-0000-4000-8000-000000000002','drh');
set local request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","aal":"aal2","role":"authenticated"}';
set local role authenticated;
do $$
declare
 batch jsonb:='[{"matricule":"0080","lastName":"Test","firstNames":"Alpha","sites":[],"assignmentStart":"2025-01-01","contracts":[{"type":"cdi","start":"2025-01-01","salary":100}]}]';
 job uuid; assignment uuid; pos uuid; e uuid; c uuid; a jsonb; rec jsonb;
begin
 perform hcm_import(batch);
 begin
 perform hcm_import(jsonb_set(batch,'{0,matricule}','"0081"')||batch);
 raise exception 'doublon accepté';
 exception when raise_exception then if sqlerrm='doublon accepté' then raise; end if; end;
 assert not exists(select from employees where matricule='0081');
 select id into e from employees where matricule='0080';
 select id into c from contracts where employee_id=e;
 assert hcm_metrics('2025-01-01','2025-01-31','')->>'payroll'='100';
 perform hcm_action('save','{"kind":"measure","body":{"name":"Test","date":"2025-01-01","hours":"100","lost":"10","output":"180","budget":"100","actual":"107"}}');
 assert hcm_metrics('2025-01-01','2025-01-31','')->>'variance'='7';
 assert (hcm_metrics('2025-01-01','2025-01-31','')->>'productivity')::numeric=2;
 assert (hcm_metrics('2025-01-01','2025-01-31','')->>'absence')::numeric=10;
 perform hcm_action('save','{"kind":"group","body":{"name":"G"}}');
 rec:=hcm_action('list','{}')->0;
 perform hcm_action('save',jsonb_build_object('kind','company','body',jsonb_build_object('name','F','group',rec->>'id')));
 begin perform hcm_action('archive',rec); raise exception 'groupe utilisé';
 exception when raise_exception then if sqlerrm='groupe utilisé' then raise; end if; end;
 perform hcm_action('save','{"kind":"rule","body":{"name":"Test","term":"Test"}}');
 begin
 perform hcm_action('save',jsonb_build_object('employee',e,'kind','amendment','body',jsonb_build_object('name','A','contract',c,'text','autre')));
 raise exception 'règle ignorée';
 exception when raise_exception then if sqlerrm='règle ignorée' then raise; end if; end;
 -- Le poste analytique doit correspondre à l’affectation officielle active.
 insert into job_titles(name) values('Référence de test') returning id into job;
 update assignments set job_title_id=job where employee_id=e returning id into assignment;
 rec:=fiche_records('organisation')->0;
 perform hcm_action('save',jsonb_build_object('kind','cost','body',jsonb_build_object('name','CC','company',rec->>'id')));
 rec:=fiche_records('organisation')->0;
 perform hcm_action('save',jsonb_build_object('kind','position','body',jsonb_build_object('name','Atelier','cost',rec->>'id','job',job,'target',1)));
 pos:=(fiche_records('organisation')->0->>'id')::uuid;
 a:=jsonb_build_object('employee',e,'kind','placement','body',jsonb_build_object('name','Atelier','position',pos,'assignment',gen_random_uuid()));
 begin perform hcm_action('save',a); raise exception 'Affectation incorrecte acceptée';
 exception when raise_exception then if sqlerrm<>'Affectation absente ou modifiée' then raise; end if; end;
 perform hcm_action('save',jsonb_set(a,'{body,assignment}',to_jsonb(assignment)));
 assert fiche_records('staff')->0->>'matched'='true';
 update assignments set job_title_id=null where employee_id=e;
 assert fiche_records('staff')->0->>'matched'='false';
 assert fiche_records('family',e)='[]';
 assert jsonb_array_length(fiche_records('assignment',e))=3;
 a:=jsonb_build_object('employee',e,'kind','bank','body',jsonb_build_object('name','Banque','account','123456789123'));
 perform hcm_action('save',a);
 rec:=hcm_action('list',a)->0;
 assert not (rec->'body' ? 'cipher') and rec->'body'->>'last4'='9123';
 assert fiche_records('family',e)='[]';
 assert not (fiche_records('history',e)->0->'body' ? 'last4');
 assert hcm_action('reveal',rec)='"123456789123"'::jsonb;
 select employee_id into e from profiles where email='employee@example.test';
 insert into contracts(employee_id,type,start_date) values(e,'cdi','2026-01-01') returning id into c;
 a:=jsonb_build_object('employee',e,'kind','contract','body',jsonb_build_object('name','CDI','contract',c,'text','Test'));
 perform hcm_action('save',a);
 rec:=hcm_action('list',a)->0;
 begin perform hcm_action('approve',rec); raise exception 'auto-approbation';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","aal":"aal2","role":"authenticated"}',true);
 assert jsonb_array_length(fiche_records('pending'))=1;
 perform hcm_action('approve',rec);
 assert jsonb_array_length(fiche_records('pending'))=0;
 perform set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000004","aal":"aal2","role":"authenticated"}',true);
 begin perform hcm_action('list',a); raise exception 'lecture interdite';
 exception when insufficient_privilege then null; end;
 assert hcm_action('mine','{}')='[]'::jsonb;
 perform set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003","aal":"aal2","role":"authenticated"}',true);
 rec:=hcm_action('mine','{}')->0;
 perform hcm_action('sign',rec||'{"consent":"yes"}'::jsonb);
 assert hcm_action('mine','{}')->0->>'state'='signed';
 begin perform hcm_action('sign',rec||'{"consent":"yes"}'::jsonb); raise exception 'rejeu';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
