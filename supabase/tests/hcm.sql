-- Banc isolé avec identités simulées.
begin;
do $$
declare
 batch jsonb:='[{"matricule":"0001","lastName":"Test","firstNames":"Alpha","sites":[],"assignmentStart":"2025-01-01","contracts":[{"type":"cdi","start":"2025-01-01","salary":100}]}]';
 e uuid; c uuid; a jsonb; rec jsonb;
begin
 perform hcm_import(batch);
 begin
 perform hcm_import(jsonb_set(batch,'{0,matricule}','"0002"')||batch);
 raise exception 'doublon accepté';
 exception when raise_exception then if sqlerrm='doublon accepté' then raise; end if; end;
 assert (select count(*) from employees)=1;
 select id into e from employees;
 select id into c from contracts;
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
 a:=jsonb_build_object('employee',e,'kind','bank','body',jsonb_build_object('name','Banque','account','123456789123'));
 perform hcm_action('save',a);
 rec:=hcm_action('list',a)->0;
 assert not (rec->'body' ? 'cipher') and rec->'body'->>'last4'='9123';
 assert hcm_action('reveal',rec)='"123456789123"'::jsonb;
 a:=jsonb_build_object('employee',e,'kind','contract','body',jsonb_build_object('name','CDI','contract',c,'text','Test'));
 perform hcm_action('save',a);
 rec:=hcm_action('list',a)->0;
 begin perform hcm_action('approve',rec); raise exception 'auto-approbation';
 exception when insufficient_privilege then null; end;
 perform set_config('test.uid','00000000-0000-4000-8000-000000000002',true);
 perform hcm_action('approve',rec);
 perform set_config('test.role','employe',true);
 begin perform hcm_action('list',a); raise exception 'lecture interdite';
 exception when insufficient_privilege then null; end;
 assert hcm_action('mine','{}')='[]'::jsonb;
 perform set_config('test.uid',e::text,true);
 rec:=hcm_action('mine','{}')->0;
 perform hcm_action('sign',rec||'{"consent":"yes"}'::jsonb);
 assert hcm_action('mine','{}')->0->>'state'='signed';
 begin perform hcm_action('sign',rec||'{"consent":"yes"}'::jsonb); raise exception 'rejeu';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
