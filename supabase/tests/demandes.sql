-- Base jetable, aucun appel externe.
begin;
insert into auth.users(id,email)
select ('20000000-0000-4000-8000-00000000000'||n)::uuid,'requests'||n||'@example.test'
from generate_series(1,3) n;
insert into public.user_roles(user_id,role) values('20000000-0000-4000-8000-000000000002','manager');
update public.employees set manager_id=(select employee_id from profiles where email='requests2@example.test')
where id=(select employee_id from profiles where email='requests3@example.test');
set local role authenticated;
set local request.jwt.claims='{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
do $$
declare
 board jsonb:=public.fr_requests('list','{}');
 member uuid:=(board->'team'->0->>'id')::uuid;
 req jsonb;
begin
 assert member is not null;
 assert board->>'admin'='false';
 req:=public.fr_requests('create',jsonb_build_object('kind','extra','details',
  jsonb_build_object('team',jsonb_build_array(member),'reason','Test','hours',2,'start',current_date)));
 begin
  perform public.fr_requests('approve',jsonb_build_object('id',req));
  raise exception 'Auto-approbation acceptée';
 exception when raise_exception then
  if sqlerrm<>'Self approval' then raise; end if;
 end;
 perform set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
 assert public.fr_requests('list','{}')->>'admin'='true';
 perform public.fr_requests('approve',jsonb_build_object('id',req));
 assert public.fr_requests('list','{}')->'rows'->0->>'stage'='approved';
end $$;
rollback;
