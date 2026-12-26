# Fabri RH — règles de travail du projet

Ces règles s'appliquent aux contributions humaines et aux agents de développement de ce dépôt autonome (`MenendezON/fabrirh`). Lire `README.md` et les documents métier pertinents avant de modifier une fonctionnalité.

## 1. Sécurité et données RH

- Les droits sont définis en base (`public.user_roles`, `roles`, `permissions`, `role_permissions`, `user_scopes`). Un compte peut cumuler plusieurs rôles actifs : une ligne par rôle, `archived_at` indique la désactivation. Ne pas supposer qu'il n'existe qu'un rôle par compte.
- Les politiques RLS, `has_permission(resource, action)` et `has_permission_on(resource, action, employee_id)` sont l'autorité. Les vérifications UI (`usePermissions`, `usePermission`, `RequirePermission`, parfois `RequireRole`) facilitent la navigation mais ne remplacent pas les contrôles serveur/base. `get_my_role()` fournit un rôle affiché, pas une matrice exhaustive des droits.
- Respecter les périmètres (tout, site, unité, équipe, soi-même), les permissions distinctes sur données sensibles, rémunération, documents confidentiels et appréciations, et le MFA (`mfa_ok`, niveau `aal2` si exigé par un rôle actif).
- Les opérations privilégiées passent par `createServerFn` et `requireSupabaseAuth`. Vérifier les droits de l'utilisateur authentifié (ex. `has_permission('users', 'create')`) avant de charger le client `supabaseAdmin` par import dynamique dans le handler. Retourner le strict nécessaire au navigateur. Ne jamais accorder `employees:view` global à l'admin IT pour contourner un problème d'invitation.
- `listAccessRequests` dans `src/lib/users.functions.ts` lit d'abord les demandes avec le client utilisateur soumis à RLS puis enrichit seulement les dossiers concernés côté serveur : nom, matricule et adresse d'invitation si la demande est en attente. `inviteEmployees` privilégie une adresse professionnelle valide, sinon personnelle ; le mode `dryRun` ne doit jamais envoyer d'e-mail ni créer de compte. Ne jamais déplacer un compte déjà lié à un autre dossier ; comptabiliser le succès après contrôle du lien.
- Le rôle `service_role` peut lire `v_employee_current` via le script SQL 17 ; ne pas étendre les droits anonymes ou des utilisateurs ni désactiver `security_invoker` pour une vue RH.
- Ne jamais versionner `.env`, `.env.local`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, clés d'API, données personnelles réelles, exports RH ou captures identifiantes. Utiliser des fixtures fictives. Une clé publique Supabase seule ne donne pas des droits serveur.
- L'inscription publique doit rester désactivée. Après le script 10, le déclencheur `handle_new_user` crée/rattache un dossier employé et attribue les rôles `admin_it` et `drh` si aucun admin IT actif n'existe. Le rôle employé est attribué lors du rattachement. Le rôle `admin_rh` est historique, pas le rôle à utiliser pour les nouveaux administrateurs.

## 2. Schéma, historiques et paramètres

- Préserver l'audit (`set_audit_columns`, `log_audit`) et le modèle d'archivage (`id`, `created_at`, `updated_at`, `created_by`, `updated_by`, `archived_at` pour les tables métier concernées). Les clients ne disposent pas du DELETE métier : archiver, ne pas effacer les dossiers pour corriger un affichage.
- Les règles métier paramétrables sont dans `public.settings` (valeur et unité). Ne pas figer un délai ou un seuil dans une nouvelle fonctionnalité. Les champs RH calculés (âge, ancienneté, jours restants, retraite) doivent provenir de vues/règles dédiées, pas de duplications persistantes.
- Les migrations vivent dans `drizzle/migrations/`, les compléments dans `docs/sql-manuel/`. Ajouter un script numéroté et rejouable si nécessaire, documenter les prérequis et la vérification. Le script `supabase/apply-all.sh` initialise une base neuve ; ne pas relancer toutes les migrations sur une base en production.
- Après un changement de schéma, régénérer les types utilisés par l'application : `supabase gen types typescript --project-id <ref> > src/integrations/supabase/types.ts`. Vérifier que la base correspond aux types et ne pas contourner une erreur de type par `any` sans justification.
- Les tâches planifiées alimentent les notifications et éventuellement `notification_outbox`. La mise en file n'est pas une preuve d'envoi ; un service de distribution des e-mails est nécessaire. Ne jamais envoyer un lot d'invitations réelles pour tester.

## 3. Interface et architecture applicative

- Les routes connectées sont dans `src/routes/_authenticated/` et utilisent `AppShell` ; préserver le garde d'authentification et MFA. `routeTree.gen.ts` est généré par TanStack Router : ne pas l'éditer à la main.
- Le menu du compte se trouve dans `src/components/account-menu.tsx`, à côté de `NotificationBell`, dans les deux en-têtes (bureau et mobile). Conserver l'action `useSignOut()` : elle vide le cache RH et les brouillons, ferme la session et redirige vers `/auth`. Ne pas dupliquer le bloc d'identité dans la barre latérale.
- Utiliser les composants UI existants, les tokens Tailwind, la navigation au clavier, les libellés accessibles et les états chargement/vide/erreur. Tester au minimum le bureau et un téléphone de 320–390 px pour une modification du shell. Les avatars utilisent les initiales, sans supposer qu'une photo est disponible.
- Les traductions passent par `useI18n()` / `tr()` ; ajouter les mêmes clés dans `src/lib/i18n/fr.ts` et `en.ts`. Ne pas traduire les codes métier stockés. Les dates Africa/Dakar et montants FCFA passent par `src/lib/format.ts`.
- Rendre le libre-service explicite : Mon profil ne montre que les données propres autorisées. Préserver les onglets Mes coordonnées et Mes attestations ainsi que le lien de demande d'accès RH.
- Ne pas transformer une simulation d'import en écriture automatique sans validation d'un workflow transactionnel et des règles de dédoublonnage.

## 4. Tests, publication et documentation

- Vérifier `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:sql`, `npm audit` et `python -B scripts/test_work_orders.py`. Ajouter des tests ciblés, notamment de refus d'accès, de fuite de données et de simulation sans e-mails pour les changements d'invitations.
- Tester les migrations sur une base jetable ; `supabase/tests/local/run-all.sh` supprime et recrée sa base de test. Les tests SQL réels, le stockage, le MFA et la délivrabilité e-mail requièrent une recette Supabase isolée.
- Préférer une branche dédiée et une pull request claire. Inspecter les changements, actualiser `README.md`, `docs/guide-utilisation.md`, la checklist `docs/recette.md`, les documents techniques pertinents et `roadmap.md` au même moment. Ne pas affirmer que le code est déployé ou que des tests réels sont réussis sans vérification.

## Dossier salarié unique

Intégrer les fonctions de src/hcm dans leur rubrique métier. Utiliser l’identifiant de la fiche ouverte et la RPC fiche_records pour les lectures ciblées. Conserver les affectations et contrats existants comme références. Vérifier les contrôles côté SQL avec npm run test:sql après tout changement de périmètre.
