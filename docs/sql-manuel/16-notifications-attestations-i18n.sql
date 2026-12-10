-- 16-notifications-attestations-i18n.sql — les notifications d'attestation portent des données structurées
-- (type de document, décision, réponse RH) pour que l'application les affiche dans la langue de l'utilisateur.
-- Les champs `title` et `message` (français) restent renseignés : ils servent aux e-mails et aux anciennes lignes.
-- Prérequis : script 14. Idempotent.
BEGIN;

CREATE OR REPLACE FUNCTION public.notify_document_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _name text; _label text;
BEGIN
  IF NEW.status <> 'pending' THEN RETURN NEW; END IF;
  SELECT trim(first_names || ' ' || last_name) INTO _name FROM public.employees WHERE id = NEW.employee_id;
  _label := CASE NEW.kind WHEN 'attestation_conge' THEN 'attestation de congé' ELSE 'attestation de travail' END;
  WITH ins AS (
    INSERT INTO public.notifications (user_id, kind, payload, dedupe_key)
    SELECT DISTINCT ur.user_id, 'document_request',
           jsonb_build_object('title', 'Demande d''attestation à traiter',
                              'message', COALESCE(_name, 'Un employé') || ' — ' || _label,
                              'employee_id', NEW.employee_id, 'employee_name', _name, 'request_id', NEW.id,
                              'doc_kind', NEW.kind),
           NEW.id::text
    FROM public.notification_recipients nr
    JOIN public.user_roles ur ON ur.role = nr.role AND ur.archived_at IS NULL
    JOIN public.profiles p ON p.id = ur.user_id AND p.archived_at IS NULL
    WHERE nr.archived_at IS NULL AND nr.kind IN ('document_request', '*')
      AND public.in_scope_for(ur.user_id, NEW.employee_id)
      AND public.user_has_permission_on(ur.user_id, 'employees', 'edit', NEW.employee_id)
    ON CONFLICT (user_id, kind, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
    RETURNING id, user_id
  )
  INSERT INTO public.notification_outbox (notification_id, channel, recipient_email)
  SELECT ins.id, 'email', p.email FROM ins JOIN public.profiles p ON p.id = ins.user_id
  WHERE p.email IS NOT NULL AND p.email <> '';
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_document_request(_id uuid, _fulfill boolean, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.document_requests; _label text; _uid uuid; _nid uuid; _mail text;
BEGIN
  SELECT * INTO r FROM public.document_requests WHERE id = _id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Demande introuvable.'; END IF;
  IF NOT public.has_permission_on('employees', 'edit', r.employee_id) THEN
    RAISE EXCEPTION 'Vous n''avez pas le droit de traiter cette demande.' USING ERRCODE = '42501';
  END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Cette demande a déjà été traitée.'; END IF;
  UPDATE public.document_requests
  SET status = CASE WHEN _fulfill THEN 'fulfilled' ELSE 'rejected' END,
      reviewed_by = auth.uid(), reviewed_at = now(), review_note = NULLIF(trim(_note), '')
  WHERE id = _id;

  _label := CASE r.kind WHEN 'attestation_conge' THEN 'attestation de congé' ELSE 'attestation de travail' END;
  SELECT id, email INTO _uid, _mail FROM public.profiles WHERE employee_id = r.employee_id AND archived_at IS NULL;
  IF _uid IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, kind, payload, dedupe_key)
    VALUES (_uid, 'document_request_decision',
            jsonb_build_object('title', CASE WHEN _fulfill THEN 'Votre attestation est prête' ELSE 'Demande d''attestation refusée' END,
                               'message', initcap(_label) || COALESCE(' — ' || NULLIF(trim(_note), ''), ''),
                               'employee_id', r.employee_id, 'request_id', r.id,
                               'doc_kind', r.kind, 'fulfilled', _fulfill, 'review_note', NULLIF(trim(_note), '')),
            r.id::text)
    ON CONFLICT (user_id, kind, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
    RETURNING id INTO _nid;
    IF _nid IS NOT NULL AND _mail IS NOT NULL AND _mail <> '' THEN
      INSERT INTO public.notification_outbox (notification_id, channel, recipient_email) VALUES (_nid, 'email', _mail);
    END IF;
  END IF;
END;
$$;


COMMIT;
