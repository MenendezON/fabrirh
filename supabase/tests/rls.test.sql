begin;
select plan(1);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.sn'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.sn');

insert into public.employees (user_id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

-- On se connecte comme l'employé A
set local role authenticated;
set local "request.jwt.claims" to
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select results_eq(
  'select count(*)::int from public.employees',
  array[1],
  'Un employé ne voit que sa propre fiche'
);

select * from finish();
rollback;