# Tests SQL en local (sans Supabase)

Le lanceur `run-all.sh` crée une base PostgreSQL jetable, simule les schémas/rôles Supabase nécessaires (`auth.users`, `auth.uid()`, rôles `anon`, `authenticated`, `service_role`, `storage.*` et stubs dans `stubs.sql`), applique les migrations, le jeu de démonstration et les scripts complémentaires 01 à 17 deux fois, puis exécute les suites listées dans le lanceur.

**Attention : opération destructive sur la base de test.** Le lanceur exécute `DROP DATABASE IF EXISTS` pour `TEST_DB` (par défaut `fms_test`), puis la recrée. Ne jamais le lancer sur un projet de production, ni avec une valeur `TEST_DB` correspondant à une base utile. Utiliser un PostgreSQL local isolé (15+ ; extensions `btree_gist` et `pgcrypto`, droits de création de bases et rôles).

```sh
PGHOST=localhost PGPORT=5432 PGUSER=postgres TEST_DB=fms_test sh supabase/tests/local/run-all.sh
```

Les suites vérifient les règles et permissions, les notifications, et les évolutions manuelles jusqu'au matricule automatique. Les vérifications du script 17 sont ajoutées à `manuel-10.test.sql` (droit `service_role` sur `v_employee_current`, pas de grant anonyme). Les scripts 16 et 17 sont inclus dans le rejeu des scripts ; le parcours des notifications FR/EN et le traitement réel des demandes doivent aussi être validés côté application.

Chaque suite SQL se termine par une exception volontaire « RÉSULTATS : N vérifications, 0 échec(s) » (la transaction est annulée). Le lanceur affiche les résultats et renvoie 0 si les suites listées passent. Lire aussi les erreurs de migration affichées pendant le rejeu ; le lanceur n'est pas un outil de migration de production.

**Limite :** la simulation ne constitue pas un vrai Supabase. Le comportement de Storage, des JWT, du MFA, de `pg_cron`, des invitations Auth et du moteur réel d'envoi des e-mails doit être confirmé dans un environnement Supabase de recette. Ne jamais utiliser une base ou des adresses réelles de salariés dans une simulation locale. Voir `docs/recette.md`.
