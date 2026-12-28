-- Mettre à jour uniquement les contrôles de rôle du module Demandes.
do $migration$
declare
  fn regprocedure;
  original text;
  revised text;
begin
  foreach fn in array array[
    'public.fr_requests(text,jsonb)'::regprocedure,
    'demandes.record_event(demandes.hr_requests,text,text,text)'::regprocedure
  ] loop
    original := pg_get_functiondef(fn);
    revised := replace(original, $old$admin:='admin_rh'=any(me.roles)$old$, $new$admin:='drh'=any(me.roles)$new$);
    revised := replace(revised, $old$array['admin_rh','gestionnaire_rh','drh']$old$, $new$array['gestionnaire_rh','drh']$new$);
    if position('admin_rh' in revised)>0 then
      raise exception 'Contrôle de rôle inattendu dans %', fn;
    end if;
    if revised <> original then execute revised; end if;
  end loop;
  if position($expected$admin:='drh'=any(me.roles)$expected$ in pg_get_functiondef('public.fr_requests(text,jsonb)'::regprocedure))=0 then
    raise exception 'Contrôle DRH absent';
  end if;
end $migration$;
