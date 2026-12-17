-- Activation explicite après configuration de Vault et du serveur.
-- À exécuter sur une seule base par déploiement. Ne jamais inscrire les secrets ici.
do $$
begin
 if not exists(select from vault.decrypted_secrets where name='travel_cron_secret' and length(decrypted_secret)>=32)
 or not exists(select from vault.decrypted_secrets where name='travel_dispatch_url' and decrypted_secret ~ '^https://[^/]+/api/travel$')
 then raise exception 'Vérifier travel_cron_secret et travel_dispatch_url dans Vault'; end if;
end $$;

select cron.schedule('travel-outbox','* * * * *',$job$
 select net.http_get(
   url := (select decrypted_secret from vault.decrypted_secrets where name='travel_dispatch_url'),
   headers := jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='travel_cron_secret')),
   timeout_milliseconds := 55000
 );
$job$);
