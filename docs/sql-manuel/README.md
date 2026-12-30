# Scripts SQL complémentaires — Fabri RH

Ces scripts complètent les migrations versionnées de `drizzle/migrations/` (0000 à 0006). Exécuter les scripts 01 à 34 dans l'ordre sur une nouvelle base ; ils sont conçus pour être rejouables, mais une base existante nécessite de vérifier ses définitions et dépendances avant toute modification. Les tests SQL locaux simulent Supabase : voir `supabase/tests/local/README.md`.

| Script | Contenu | Domaine |
|---|---|---|
| `01-colonnes.sql` | `employees.professional_email`, `employees.nationality_code`, `compensation.contract_id` (+ contrôle « même employé » + rattrapage), `documents.description`, colonnes `professional_email`, `nationality_code`, `last_change` ajoutées à `v_employee_current` | fiche / API |
| `02-appreciations.sql` | table `employee_reviews`, permission `reviews`, droits par rôle validés, RLS (personne ne voit ses propres appréciations), historique expurgé (ni commentaire ni titre) | appréciations |
| `03-api.sql` | `api_clients`, `api_call_log`, durée de vie obligatoire (`api_key_max_days`), clé non modifiable, `purge_api_call_log()` | API |
| `04-matrice-permissions.sql` | écriture de `role_permissions` par `admin_it` seul + garde-fou anti-verrouillage | permissions |
| `05-documents.sql` | bucket privé, politiques de stockage, contraintes, versions, journal d'accès, expiration (`generate_document_notifications()`) | documents |
| `06-droit-import.sql` | action `import_export:import` pour `drh` et `gestionnaire_rh` | import |
| `07-genre.sql` | colonne `employees.gender` (`F` ou `M`, facultative) et sa présence dans `v_employee_current` | identité |
| `08-role-employe.sql` | ajoute la valeur `employe` à l'énumération `app_role` — **à exécuter seul, avant le 09** (PostgreSQL interdit d'utiliser une valeur d'énumération dans la transaction qui la crée) | libre-service |
| `09-libre-service.sql` | rôle `employe` (droits en lecture sur ses seules données), rôle attribué automatiquement dès qu'un compte est lié à une fiche (`profiles.employee_id`, unique), `my_employee_id()`, demandes de changement de coordonnées validées par la RH (`contact_change_requests`, `review_contact_change`, `cancel_contact_change`) | libre-service |
| `10-comptes-dossiers.sql` | tout compte reçoit automatiquement un dossier employé (lié par e-mail s'il existe, sinon matricule provisoire `PROV-0001`…, remplaçable une fois), `employee_has_account()`, demandes d'accès RH → admin IT (`access_requests`, `review_access_request`, `cancel_access_request`), rattrapage des comptes existants | comptes / dossiers |
| `11-email-pro-notification-acces.sql` | e-mail professionnel prioritaire pour lier un compte à un dossier, notification des admin IT à chaque demande d'accès | comptes / dossiers |
| `12-periode-essai.sql` | période d'essai (1 ou 2 mois, renouvelable une fois) sur le contrat, vue `v_probation`, `renew_probation()`, paramètre `notice_days_probation` (15 j), alerte quotidienne à la DRH et aux gestionnaires RH (`generate_probation_notifications`, tâche 06 h 30) | contrats |
| `13-contrat-remuneration.sql` | composantes de rémunération pour le contrat de travail (base, sursalaire, transport, autres avantages, catégorie conventionnelle) | contrats / rémunération |
| `14-demandes-attestations.sql` | demandes d'attestation de travail et de congé (`document_requests`), annulation, décision RH, notifications | attestations |
| `15-matricule-automatique.sql` | le matricule est créé automatiquement et s'incrémente sur 4 chiffres (`0001` à `9999`) : séquence, `next_matricule()`, matricule vide rempli à la création, les comptes sans dossier reçoivent un vrai matricule (plus de `PROV-…`) | matricule |
| `16-notifications-attestations-i18n.sql` | les notifications d'attestation (nouvelle demande, décision RH) portent le type de document, la décision et la réponse RH en données structurées, pour un affichage dans la langue de l'utilisateur ; `title` et `message` restent en français pour les e-mails | attestations / langues |
| `17-invitations-acces.sql` | ajoute au rôle serveur `service_role` le droit de lire `v_employee_current` pour préparer les invitations ; aucun élargissement des droits des utilisateurs | invitations / accès |
| `18-demandes.sql` | Circuits internes, voyages et agences | Demandes |
| `18-hcm.sql` | Import transactionnel, versions privées, historique des responsables, moteur de rapports et validation de contrats. Voir [HCM](../hcm.md) pour Vault et les tâches privées. | HCM |
| `19-demandes-drh.sql` | Mise à jour du rôle DRH après 18-demandes | Demandes |
| `19-departs.sql` | Départs, journal des quitus, protection du libre-service après retrait des rôles et tâche pg_cron toutes les cinq minutes | Module 05 |
| `20-dossier-unique.sql` | Lecture par rubrique, contrôles des rattachements et des sorties concurrentes après les quatre scripts 18 et 19 | Dossier salarié |
| `21-superviseur.sql` | Ajouter le rôle à l’énumération puis valider la transaction avant le script 22 | Comptes |
| `22-journaliers.sql` | Rôle Superviseur, demandes, décisions et historique HOD et COO | Demandes |
| `23-annuaire-journaliers.sql` | Départements actifs et responsables issus de l’organigramme | Demandes |
| `24-responsables-hierarchiques.sql` | Listes HOD et COO issues du champ Responsable hiérarchique des fiches salariés | Demandes |
| `25-securite-production.sql` | Vue des sorties sous RLS, masquage des motifs, permissions des fonctions et optimisation des politiques | Production |
| `26-index-production.sql` | Index des 19 clés étrangères concernées de cette branche | Production |
| `27-notifications-journaliers.sql` | Alertes dans la cloche à chaque action et à chaque changement d’approbateur | Journaliers |
| `28-voyages.sql` | Bénéficiaires multiples, passeports chiffrés dans une table privée, retours et annulations | Demandes |
| `29-beneficiaires.sql` | Suggestions de noms de salariés en poste pour les voyages | Demandes |
| `30-type-voyage.sql` | Contrôle de la date de retour et du type de voyage | Demandes |
| `31-recherche-beneficiaires.sql` | Recherche pour les salariés actifs et les comptes autorisés à lire tout l’annuaire | Demandes |
| `32-execution.sql` | Brouillons, pièces privées, annulations, prestataire, pointage et bons de travail. Voir [configuration du traitement](../demandes.md#bons-de-travail) | Demandes |
| `33-retrait-anciens-journaliers.sql` | Retrait de l’ancien circuit RH des listes et décisions, historique conservé en base | Demandes |
| `34-heures.sql` | Heures supplémentaires, droits, notifications et clôture par la Paie. Conserve les anciennes demandes et bloque les nouvelles créations via l’ancien circuit. | Demandes |

## Procédure — base neuve ou existante

Les numéros 18 et 19 désignent chacun deux fichiers. Sur une base neuve, exécuter successivement `18-demandes.sql`, `18-hcm.sql`, `19-demandes-drh.sql` et `19-departs.sql`. Poursuivre jusqu’au script 34. Valider le script 21 avant de lancer le 22 dans une nouvelle transaction.

Le script 32 prépare la file des bons. Le traitement Python doit être installé séparément selon la [procédure de livraison](../livraison-2026-12.md). Le script 33 retire les anciens journaliers du circuit RH tout en conservant les archives.


- **Nouvelle base** : `sh supabase/apply-all.sh` applique les migrations, les scripts 01–34 et les tâches planifiées. Le paramètre `WITH_DEMO=1` est exclusivement destiné aux données fictives d'un environnement de test.
- **Base existante** : sauvegarder la base et les fichiers, vérifier l'historique des migrations, lire chaque script concerné et ses prérequis. Tester sur une copie isolée. En SQL Editor, exécuter uniquement les scripts manquants ou corrections validés dans l'ordre numérique, séparément. Ne pas rejouer toute l'initialisation sur une base en production.
- **Important** : le script 08 ajoute le rôle `employe` à l'énumération `app_role` ; il doit être validé dans une transaction distincte avant le script 09, qui l'utilise. Les scripts 09 à 17 se fondent sur les précédents.
- Vérifier les tables `employee_reviews`, `api_clients`, `api_call_log`, `access_requests`, `contact_change_requests`, `document_requests` et la vue `v_employee_current`, ainsi que le bucket privé `employee-documents`.
- Après une évolution de schéma, régénérer `src/integrations/supabase/types.ts` et tester le build. Une régénération n'est pas requise pour un changement de privilège seul.

## Tâches planifiées

`pg_cron` est activé par la migration 0006. `supabase/apply-all.sh` crée les tâches contrats, documents et API ; le script 12 programme les alertes d'essai lorsque `pg_cron` est disponible. Contrôler leur présence et leur fuseau horaire sur Supabase ; ne pas créer plusieurs tâches équivalentes.

| Tâche | Expression cron | Fonction |
| --- | --- | --- |
| `contract-notifications` | `0 6 * * *` | `public.generate_contract_notifications()` |
| `document-notifications` | `15 6 * * *` | `public.generate_document_notifications()` |
| `probation-notifications` | `30 6 * * *` | `public.generate_probation_notifications()` |
| `api-log-purge` | `30 3 * * *` | `public.purge_api_call_log(90)` |

Les expressions utilisent le fuseau du planificateur. Les alertes métier peuvent être mises en file d'attente (`notification_outbox`) ; le service de distribution e-mail doit être configuré séparément. Les invitations Auth ne passent pas par cette file.

## Vérification du script 17 — invitations et demandes d'accès

Le script 17 accorde le droit de lecture manquant sur la vue utilisée par les fonctions serveur de préparation des invitations. Il ne modifie ni `role_permissions`, ni les politiques RLS, ni les données des employés. La lecture de l'identité/e-mail des seules demandes visibles par l'admin IT est gérée dans `listAccessRequests` côté application après contrôle `users:create`.

Vérifier sur un projet autorisé :

```sql
select
  has_table_privilege('service_role', 'public.v_employee_current', 'SELECT') as lecture_serveur,
  has_table_privilege('anon', 'public.v_employee_current', 'SELECT') as lecture_anonyme;
```

Résultat attendu : `lecture_serveur = true`, `lecture_anonyme = false`. Vérifier également la préparation groupée **sans envoyer** de nouvelles invitations, puis l'affichage d'une demande d'accès avec un compte de recette. Ne pas attribuer de permission RH globale pour résoudre une erreur d'invitation ; voir `docs/recette.md`.

## Précautions et tests

- Le journal des migrations Drizzle n'enregistre pas automatiquement les scripts complémentaires manuels : maintenir l'historique de leur application par environnement. Certains scripts remplacent des fonctions, contraintes ou vues : comparer les définitions avant de les rejouer.
- Les contrôles Storage utilisent les métadonnées Supabase (`size`, `mimetype`) et nécessitent un essai réel avec un document fictif. Les droits RLS, la distribution e-mail et le MFA exigent une recette réelle.
- La suite locale `supabase/tests/local/run-all.sh` rejoue les scripts deux fois sur une base jetable. `manuel-10.test.sql` comprend les vérifications de privilèges du script 17. Ne pas exécuter le lanceur local sur la production.


## Module 05

Sur une base de recette sauvegardée avec pg_cron et `18-hcm.sql`, appliquer `19-departs.sql` avec le rôle propriétaire des tables. La migration programme immédiatement la tâche `fabri-departs`. Elle ne reprend pas les anciennes sorties. Ne pas exécuter la tâche avec une session applicative. Examiner les dossiers approuvés dont la date est passée avant activation.

Contrôler les exécutions dans cron.job_run_details et les dossiers bloqués dans Accueil. Une erreur de traitement annule la sortie et le retrait des rôles ensemble. Le code SQLSTATE apparaît sur le dossier. En cas de blocage, faire vérifier immédiatement les accès par IT, les contrats, la réembauche et le dernier administrateur. Corriger ou annuler avant le prochain passage.

Pour suspendre la tâche, un administrateur peut exécuter `select cron.unschedule('fabri-departs')` et doit alors traiter manuellement les échéances. Cette suspension ne réactive aucun rôle. Après réembauche, IT revalide les droits et le rattachement. Régénérer les types Supabase en recette et vérifier les deux signatures RPC.


## Durcissement de la version de production

Les scripts 20 à 24 couvrent le dossier salarié et les journaliers. Ils font partie de l’installation complète, mais le script 25 peut être appliqué indépendamment sur une ancienne instance. Sur une base existante, contrôlez les différences avec les définitions de la branche et sauvegardez avant toute intervention. Les deux scripts sont transactionnels et peuvent être rejoués.

1. Exécuter `npm run test:sql` puis appliquer le script 25 en recette après le 19. Garder `rh_private` hors des schémas exposés par la Data API. Le rôle connecté reçoit le droit de lire la vue et d'appeler sa fonction auxiliaire, qui contrôle à nouveau le périmètre de chaque salarié. Aucune permission de lecture directe sur les notes ou le motif brut n'est nécessaire.
2. Vérifier les droits DRH, paie et IT, puis appliquer le script 26 en fenêtre de maintenance. La création des index peut bloquer les écritures. Un délai de verrouillage dépassé annule la transaction. Analyser les sessions bloquantes avant de réessayer.
3. Relancer les conseillers Supabase. Vérifier notamment les privilèges de la fonction événementielle rls_auto_enable si elle est gérée par la plateforme. Ne pas déplacer pg_net ni révoquer en bloc les fonctions métier sans tester les tâches et les RPC concernées.
4. Sur une offre compatible, activer la protection contre les mots de passe compromis dans Supabase Auth puis vérifier les parcours de création et de réinitialisation de mot de passe. Cette option hébergée ne fait pas partie de la migration SQL.
