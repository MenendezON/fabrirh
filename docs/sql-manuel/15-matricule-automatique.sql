-- 15-matricule-automatique.sql — le matricule est créé automatiquement et s'incrémente (FM-0001, FM-0002…)
-- Prérequis : scripts 10 et 11. Idempotent.
--  1. Une séquence et la fonction next_matricule() produisent « FM- » + un numéro sur 4 chiffres minimum.
--     Un numéro déjà pris (saisi à la main auparavant) est sauté.
--  2. À la création d'un dossier, un matricule vide est rempli automatiquement (déclencheur normalize_employee).
--     Un matricule fourni explicitement (import, reprise de données) est conservé.
--  3. Un compte sans dossier existant reçoit désormais un vrai matricule FM-… (et non plus PROV-…).
--     Les matricules PROV-… déjà créés restent remplaçables une fois, comme avant.
--  Pour changer le préfixe : modifier la constante _prefix de next_matricule() (les numéros continuent).
BEGIN;

-- ---------- 1. Séquence et générateur ----------
CREATE SEQUENCE IF NOT EXISTS public.employee_matricule_seq;

-- La séquence repart après le plus grand numéro FM-… déjà présent (sans jamais reculer).
DO $$
DECLARE _max bigint; _cur bigint;
BEGIN
  SELECT COALESCE(max(substring(matricule FROM '^FM-([0-9]+)$')::bigint), 0) INTO _max FROM public.employees;
  SELECT CASE WHEN is_called THEN last_value ELSE 0 END INTO _cur FROM public.employee_matricule_seq;
  IF GREATEST(_max, _cur) > 0 THEN
    PERFORM setval('public.employee_matricule_seq', GREATEST(_max, _cur), true);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.next_matricule()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _prefix constant text := 'FM-'; _m text;
BEGIN
  LOOP
    _m := _prefix || lpad(nextval('public.employee_matricule_seq')::text, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.employees WHERE matricule = _m);
  END LOOP;
  RETURN _m;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.next_matricule() FROM PUBLIC, anon, authenticated;

-- ---------- 2. Matricule vide → automatique ----------
-- SECURITY DEFINER : le déclencheur s'exécute pour l'utilisateur connecté, qui n'a pas le droit d'appeler next_matricule().
CREATE OR REPLACE FUNCTION public.normalize_employee()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' AND COALESCE(trim(NEW.matricule), '') = '' THEN
    NEW.matricule := public.next_matricule();
  END IF;
  NEW.matricule := upper(trim(NEW.matricule));
  NEW.last_name := trim(NEW.last_name);
  NEW.first_names := trim(NEW.first_names);
  IF TG_OP = 'UPDATE' AND NEW.matricule <> OLD.matricule AND OLD.matricule !~ '^PROV-[0-9]+$' THEN
    RAISE EXCEPTION 'Le matricule est permanent et ne peut pas être modifié.';
  END IF;
  RETURN NEW;
END;
$$;

-- ---------- 3. Dossier d'un nouveau compte : vrai matricule ----------
CREATE OR REPLACE FUNCTION public.employee_for_new_account(_email text, _full_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _n int; _name text; _first text; _last text; _local text; _mail text;
BEGIN
  _mail := NULLIF(lower(trim(COALESCE(_email, ''))), '');
  IF _mail IS NOT NULL THEN
    -- 1) e-mail professionnel (prioritaire), 2) e-mail personnel ; seulement si le dossier est unique, actif et libre
    SELECT count(*), (array_agg(e.id))[1] INTO _n, _id
    FROM public.employees e
    WHERE e.archived_at IS NULL AND lower(e.professional_email) = _mail
      AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.employee_id = e.id);
    IF _n = 1 THEN RETURN _id; END IF;
    IF _n = 0 THEN
      SELECT count(*), (array_agg(e.id))[1] INTO _n, _id
      FROM public.employees e
      WHERE e.archived_at IS NULL AND lower(e.email) = _mail
        AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.employee_id = e.id);
      IF _n = 1 THEN RETURN _id; END IF;
    END IF;
  END IF;

  _name := NULLIF(trim(regexp_replace(COALESCE(_full_name, ''), '\s+', ' ', 'g')), '');
  _local := COALESCE(NULLIF(split_part(COALESCE(_email, ''), '@', 1), ''), 'Utilisateur');
  IF _name IS NULL THEN
    _first := 'À compléter'; _last := _local;
  ELSIF position(' ' IN _name) = 0 THEN
    _first := 'À compléter'; _last := _name;
  ELSE
    _last := substring(_name FROM '[^ ]+$');
    _first := trim(substring(_name FROM 1 FOR length(_name) - length(_last)));
  END IF;

  INSERT INTO public.employees (matricule, first_names, last_name, professional_email)
  VALUES (public.next_matricule(), _first, _last, _mail)
  RETURNING id INTO _id;
  RETURN _id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.employee_for_new_account(text, text) FROM PUBLIC, anon, authenticated;

COMMIT;
