do $$
begin
 assert (select reloptions @> array['security_invoker=true'] from pg_class where oid='public.v_exit_details'::regclass);
 assert not has_table_privilege('anon','public.v_exit_details','SELECT');
 assert not has_function_privilege('anon','rh_private.exit_fields(uuid)','EXECUTE');
 assert not has_function_privilege('anon','public.normalize_employee()','EXECUTE');
 assert not has_column_privilege('authenticated','public.exits','notes','SELECT');
 assert not has_column_privilege('authenticated','public.exits','reason_id','SELECT');
 assert has_table_privilege('authenticated','public.v_exit_details','SELECT');
end $$;
