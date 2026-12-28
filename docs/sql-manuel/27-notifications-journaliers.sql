-- Un événement validé et ses notifications sont enregistrés dans la même transaction.
begin;
create or replace function demandes.notify_daily_event() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
declare
 r demandes.daily;
 event_key text;
 reviewer uuid;
begin
 select * into strict r from demandes.daily where id=new.request_id and rev=new.rev;
 case new.action
  when 'submit' then
    event_key:=case when new.rev=1 then 'submitted' else 'resubmitted' end;
    reviewer:=r.hod;
  when 'approve' then
    if r.stage='coo' then
      event_key:='hod_approved';
      reviewer:=r.coo;
    else
      event_key:='coo_approved';
    end if;
  when 'return' then
    event_key:=case when new.actor=r.hod then 'hod_returned' else 'coo_returned' end;
  else raise exception 'Unknown daily action';
 end case;

 -- Aucun commentaire ni renseignement personnel dans la cloche.
 insert into public.notifications(user_id,kind,payload,dedupe_key)
 select recipient,'daily_request',
   jsonb_build_object('request_id',r.id,'rev',new.rev,'event',label),
   r.id::text||':'||new.rev::text
 from (values (r.requester,event_key),
       (reviewer,case when reviewer=r.hod then 'hod_pending' else 'coo_pending' end)
 ) targets(recipient,label)
 where recipient is not null
 on conflict (user_id,kind,dedupe_key) where dedupe_key is not null do nothing;
 return new;
end $$;
revoke all on function demandes.notify_daily_event() from public,anon,authenticated;
drop trigger if exists daily_notifications on demandes.daily_events;
create trigger daily_notifications after insert on demandes.daily_events
 for each row execute function demandes.notify_daily_event();
commit;
