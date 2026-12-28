-- Compatible avec PGlite et la sortie TAP. Les fiches sont créées par handle_new_user.
begin;
select '1..1';
insert into auth.users (id,email) values
  ('11111111-1111-1111-1111-111111111111','a@test.sn'),
  ('22222222-2222-2222-2222-222222222222','b@test.sn');
-- Un premier compte peut avoir reçu des droits d’administration.
delete from public.user_roles where user_id='11111111-1111-1111-1111-111111111111' and role<>'employe';
set local role authenticated;
set local "request.jwt.claims" to
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal1"}';
do $$
begin
 if (select count(*) from public.employees) <> 1 or not exists (
   select from public.employees where id=public.my_employee_id()
 ) then raise exception 'Le salarié doit voir uniquement sa propre fiche'; end if;
end $$;
select 'ok 1 - Un employé ne voit que sa propre fiche';
rollback;
