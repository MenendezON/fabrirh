-- Base jetable, aucun appel externe.
begin;
insert into auth.users(id,email)
select ('20000000-0000-4000-8000-00000000000'||n)::uuid,'requests'||n||'@example.test'
from generate_series(1,3) n;
insert into public.user_roles(user_id,role) values('20000000-0000-4000-8000-000000000002','manager');
update public.employees set manager_id=(select employee_id from profiles where email='requests2@example.test')
where id=(select employee_id from profiles where email='requests3@example.test');
-- Reconstituer un dossier antérieur au script 22 dans la base jetable.
alter table demandes.hr_requests disable trigger stop_old_daily;
insert into demandes.hr_requests(id,owner_id,kind,stage,details)
 values ('30000000-0000-4000-8000-000000000099','20000000-0000-4000-8000-000000000002','daily','hr','{}');
alter table demandes.hr_requests enable trigger stop_old_daily;
-- Dossier HS historique antérieur à la migration 34.
alter table demandes.hr_requests disable trigger stop_old_extra;
insert into demandes.hr_requests(id,owner_id,kind,stage,details) values
 ('30000000-0000-4000-8000-000000000098','20000000-0000-4000-8000-000000000002','extra','hr','{}');
alter table demandes.hr_requests enable trigger stop_old_extra;
set local role authenticated;
set local request.jwt.claims='{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
do $$
declare
 board jsonb:=public.fr_requests('list','{}');
 member uuid:=(board->'team'->0->>'id')::uuid;
 req jsonb;
begin
 assert member is not null;
 assert jsonb_array_length(board->'rows')=1 and board#>>'{rows,0,kind}'='extra', 'Ancien journalier visible par le demandeur';
 assert board->>'admin'='false';
 begin
 req:=public.fr_requests('create',jsonb_build_object('kind','extra','details',
  jsonb_build_object('team',jsonb_build_array(member),'reason','Test','hours',2,'start',current_date)));
 raise exception 'Accès direct aux RH';
 exception when raise_exception then if sqlerrm not like 'Utiliser le circuit HOD%' then raise;end if;end;
 req:=to_jsonb('30000000-0000-4000-8000-000000000098'::text);
 begin
  perform public.fr_requests('approve',jsonb_build_object('id',req));
  raise exception 'Auto-approbation acceptée';
 exception when raise_exception then
  if sqlerrm<>'Self approval' then raise; end if;
 end;
 perform set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
 assert public.fr_requests('list','{}')->>'admin'='true';
 assert public.fr_requests('list','{"focus":"30000000-0000-4000-8000-000000000099"}')->'rows'='[]'::jsonb;
 begin
  perform public.fr_requests('approve','{"id":"30000000-0000-4000-8000-000000000099"}');
  raise exception 'Validation RH obsolète';
 exception when no_data_found then null;end;
 perform public.fr_requests('approve',jsonb_build_object('id',req));
 assert public.fr_requests('list','{}')->'rows'->0->>'stage'='approved';
end $$;
reset role;
do $$ begin
 assert exists(select from demandes.hr_requests where id='30000000-0000-4000-8000-000000000099' and stage='hr' and archived_at is null);
end $$;
rollback;
