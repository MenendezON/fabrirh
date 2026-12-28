# Hébergement autonome — Fabri RH

Le dépôt `MenendezON/fabrirh` est autonome. Le serveur TanStack Start est construit avec Vite et Nitro, et la base appartient au propriétaire du projet Supabase. Aucun service Lovable n'est requis pour exécuter l'application.

## 1. Préparer l'environnement Supabase

- Choisir un projet isolé pour les tests et un projet distinct pour la production. Sélectionner la région et les sauvegardes selon les besoins de latence, de confidentialité et de continuité.
- Dans les réglages du projet, récupérer l'URL du projet, la clé publique publishable (ou anon historique) et la clé privilégiée serveur (service role/équivalent supporté). Ne pas copier de vraie clé dans un ticket ou Git.
- Dans Auth, activer le fournisseur e-mail et désactiver l'inscription publique. Les comptes sont créés/invités par les administrateurs autorisés. Configurer l'adresse du site (`Site URL`) et les URL autorisées de redirection, notamment `http://localhost:8080/reset-password` pour le développement et `https://<application>/reset-password` pour la production ; ajouter explicitement les aperçus de test utiles. Éviter les redirections excessivement larges.
- Configurer et tester l'envoi d'e-mails Supabase Auth (SMTP, domaine, expéditeur, modèles invitation et réinitialisation, limites). Tester avec une adresse de test réellement joignable. Un domaine `.test` est réservé aux tests et ne permet pas de valider la réception.

## 2. Initialiser ou mettre à niveau la base

Sur un projet neuf, définir la chaîne `DATABASE_URL` localement depuis les informations de connexion Supabase (connexion directe ou pooler de session compatible avec psql), puis :

```sh
sh supabase/apply-all.sh
```

Le script exécute les migrations Drizzle 0000 à 0006, les scripts SQL complémentaires 01 à 33, puis programme les tâches. `WITH_DEMO=1` est réservé à un environnement jetable, avec 40 employés fictifs. Ne jamais l'utiliser sur la production.

Sur un projet existant, sauvegarder la base et les documents, vérifier les scripts déjà appliqués et appliquer seulement les compléments nécessaires dans le bon ordre (voir `docs/sql-manuel/README.md`). Le script 17 accorde `SELECT` sur `public.v_employee_current` au seul rôle serveur concerné `service_role` ; il ne modifie pas les politiques RLS des utilisateurs. Si la préparation des invitations échoue, vérifier le droit sans ouvrir l'accès aux dossiers RH.

Créer le premier compte contrôlé via Supabase Auth après les scripts. Le déclencheur en fait un admin IT et DRH si aucun admin IT actif n'existe et lie un dossier employé. Terminer le MFA. Ne pas créer des comptes via inscription publique, ni promouvoir manuellement des comptes ordinaires sans vérifier leurs droits.

## 3. Variables d'environnement

| Variables | Emplacement |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` | `.env.local` et variables de build de l'hébergeur |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | serveur local et runtime de l'hébergeur |
| `SUPABASE_SERVICE_ROLE_KEY` | serveur/runtime uniquement (secret) |
| `DATABASE_URL` | poste/outil SQL (secret, non requis dans le navigateur) |
| `VITE_SITE_URL`, `VITE_PLAUSIBLE_DOMAIN`, `VITE_PLAUSIBLE_SRC` | facultatives ; voir `docs/qualite-web.md` |

Utiliser Node.js 24.15 ou plus récent dans la série 24 avec npm. Vercel et GitHub Actions utilisent `npm ci` et le fichier `package-lock.json`.

En local : `cp .env.example .env.local`, remplir les valeurs, `npm ci`, puis `npm run dev`. Les fonctions serveur privilégiées vérifient d'abord la session et les permissions ; ne jamais fournir la clé serveur à du code client ou préfixée `VITE_`.

Après mise à jour du schéma, régénérer les types utilisés par le client :

```sh
npx supabase login
npx supabase gen types typescript --project-id REF > src/integrations/supabase/types.ts
npm audit --audit-level=high
npm run lint -- --max-warnings=0
npx tsc --noEmit
npm test
npm run test:sql
npm run build
```

## 4. Déployer l'application

- **Vercel** : importer le dépôt GitHub, configurer les variables, utiliser `npm run build`. Nitro détecte le preset Vercel ou le preset peut être spécifié via `NITRO_PRESET` ; vérifier le résultat de build et les fonctions serveur.
- **Netlify** : importer le dépôt, vérifier `netlify.toml`, configurer les variables et le build.
- **Serveur Node** : construire avec le preset `node-server` si nécessaire ; démarrer le serveur produit par Nitro, `node .output/server/index.mjs`, derrière une configuration HTTPS adaptée. Fournir les secrets uniquement au runtime.

Après fusion de la pull request, vérifier le statut de déploiement de l'hébergeur, et l'adresse publique réelle. Mettre à jour `VITE_SITE_URL` et les URL de redirection Auth lorsque le domaine change. La fusion GitHub seule ne signifie pas que la version est active.

## 5. Alertes et e-mails

Deux circuits sont distincts :

- Invitations et réinitialisations utilisent Supabase Auth. Vérifier redirection `/reset-password`, expéditeur, SMTP, quotas et réception ; une invitation acceptée par le serveur ne garantit pas la livraison du message.
- Les notifications métier (contrats, documents, périodes d'essai, demandes d'accès et d'attestation) apparaissent dans la cloche. Les procédures SQL planifiées ou déclencheurs alimentent aussi `notification_outbox` pour les notifications e-mail concernées. Aucun consommateur de cette file n'est fourni dans ce dépôt : configurer et tester un service serveur approprié avant de promettre la distribution.

Les tâches `pg_cron` doivent être vérifiées sur le projet (contrats, documents, périodes d'essai, purge du journal API). Voir les horaires dans `docs/sql-manuel/README.md`, vérifier le fuseau du planificateur ; les écrans présentent les dates selon Africa/Dakar.

## 6. Recette avant ouverture

- Tester la connexion et le MFA avec des comptes fictifs par rôle ; vérifier que les droits RH et le libre-service restent cloisonnés.
- Tester le menu compte sur ordinateur/mobile, la déconnexion, une demande d'accès RH, la préparation groupée sans envoi et l'invitation d'un seul compte de recette avec une adresse réelle. Contrôler la liaison compte–fiche et exclure les comptes déjà associés.
- Vérifier le bucket privé `employee-documents`, l'accès signé et l'audit ; vérifier les jobs et les alertes métier.
- Mesurer les performances et exécuter `docs/recette.md`. Vérifier la sauvegarde/restauration sur un environnement isolé. Ne pas injecter des données réelles pour tester les e-mails.

## 7. Reprise de données existantes

Pour une reprise depuis un ancien système (dont Lovable Cloud), préparer un inventaire des tables, comptes, pièces jointes et référentiels. Exporter, contrôler et valider le mapping sur un projet de test ; la simulation de l'import Excel/CSV de Fabri RH ne crée pas les employés. Une migration réelle doit être contrôlée, transactionnelle et faire l'objet d'un rapprochement d'effectif. Restaurer séparément les fichiers privés et leurs métadonnées ; vérifier les rôles, comptes et droits après la reprise.
