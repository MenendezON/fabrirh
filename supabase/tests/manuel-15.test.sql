-- Tests de docs/sql-manuel/15-matricule-automatique.sql (après application, avec supabase/seed.sql).
-- Transaction annulée : se termine toujours par « RÉSULTATS ».
CREATE OR REPLACE FUNCTION pg_temp.chk(_ok boolean, _label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('t.total', (COALESCE(NULLIF(current_setting('t.total', true), ''), '0')::int + 1)::text, true);
  IF NOT COALESCE(_ok, false) THEN
    PERFORM set_config('t.failed', (COALESCE(NULLIF(current_setting('t.failed', true), ''), '0')::int + 1)::text, true);
  END IF;
  PERFORM set_config('t.out', COALESCE(current_setting('t.out', true), '') || E'\n[' || CASE WHEN COALESCE(_ok, false) THEN 'OK' ELSE 'ÉCHEC' END || '] ' || _label, true);
END $$;

DO $$
DECLARE
  a text; b text; c text; n_a bigint; n_b bigint; taken text; d text; e text; f text;
  emp uuid; prov uuid; acc uuid; blocked boolean;
BEGIN
  -- ---------- 1. Matricule vide → automatique ----------
  INSERT INTO public.employees (first_names, last_name) VALUES ('Auto', 'Un') RETURNING matricule INTO a;
  PERFORM pg_temp.chk(a ~ '^[0-9]{4}$', 'un dossier créé sans matricule reçoit un matricule à 4 chiffres');

  INSERT INTO public.employees (matricule, first_names, last_name) VALUES ('', 'Auto', 'Deux') RETURNING matricule INTO b;
  PERFORM pg_temp.chk(b ~ '^[0-9]{4}$', 'un matricule vide est rempli automatiquement');

  n_a := a::bigint;
  n_b := b::bigint;
  PERFORM pg_temp.chk(n_b = n_a + 1, 'le numéro s''incrémente de 1 à chaque création');

  -- ---------- 2. Un matricule fourni est conservé ----------
  INSERT INTO public.employees (matricule, first_names, last_name) VALUES ('t15-manuel', 'Manuel', 'Trois') RETURNING matricule INTO c;
  PERFORM pg_temp.chk(c = 'T15-MANUEL', 'un matricule fourni est conservé (mis en majuscules)');

  -- ---------- 3. Un numéro déjà pris est sauté ----------
  taken := lpad((n_b + 1)::text, 4, '0');
  INSERT INTO public.employees (matricule, first_names, last_name) VALUES (taken, 'Pris', 'Quatre');
  INSERT INTO public.employees (first_names, last_name) VALUES ('Auto', 'Cinq') RETURNING matricule INTO d;
  PERFORM pg_temp.chk(d <> taken AND d ~ '^[0-9]{4}$', 'un numéro déjà pris est sauté, jamais de doublon');

  -- ---------- 4. Le matricule reste permanent ----------
  blocked := false;
  BEGIN
    UPDATE public.employees SET matricule = 'T15-AUTRE' WHERE matricule = a;
  EXCEPTION WHEN OTHERS THEN blocked := true;
  END;
  PERFORM pg_temp.chk(blocked, 'un matricule automatique ne peut pas être modifié ensuite');

  -- Un ancien matricule provisoire reste remplaçable une fois.
  INSERT INTO public.employees (matricule, first_names, last_name) VALUES ('PROV-9001', 'Ancien', 'Provisoire') RETURNING id INTO prov;
  UPDATE public.employees SET matricule = '7777' WHERE id = prov;
  PERFORM pg_temp.chk((SELECT matricule FROM public.employees WHERE id = prov) = '7777', 'un ancien PROV-… peut encore être remplacé une fois');

  -- ---------- 5. Dossier d'un nouveau compte ----------
  acc := public.employee_for_new_account('nouveau.compte15@test.local', 'Nouveau Compte');
  e := (SELECT matricule FROM public.employees WHERE id = acc);
  PERFORM pg_temp.chk(e ~ '^[0-9]{4}$', 'un compte sans dossier reçoit un vrai matricule à 4 chiffres, plus de PROV-…');

  -- ---------- 6. Droits ----------
  PERFORM pg_temp.chk(has_function_privilege('authenticated', 'public.next_matricule()', 'EXECUTE') = false
                      AND has_function_privilege('anon', 'public.next_matricule()', 'EXECUTE') = false,
                      'next_matricule() n''est pas appelable depuis l''application');

  -- ---------- 7. Rejeu : la séquence ne recule jamais ----------
  f := public.next_matricule();
  PERFORM pg_temp.chk(f::bigint > n_b, 'la séquence n''a jamais reculé');

  -- ---------- 8. Épuisement : au-delà de 9999, la création est refusée ----------
  PERFORM setval('public.employee_matricule_seq', 9999, true);
  blocked := false;
  BEGIN
    INSERT INTO public.employees (first_names, last_name) VALUES ('Trop', 'Plein');
  EXCEPTION WHEN OTHERS THEN blocked := SQLERRM LIKE '%épuisés%';
  END;
  PERFORM pg_temp.chk(blocked, 'au-delà de 9999 la création est refusée avec un message clair');

  RAISE EXCEPTION E'RÉSULTATS : % vérifications, % échec(s)%', current_setting('t.total'), COALESCE(NULLIF(current_setting('t.failed', true), ''), '0'), current_setting('t.out');
END $$;
