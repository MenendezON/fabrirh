# Fabri RH — Gestion du personnel de Fabrimétal Sénégal

Application interne de gestion des ressources humaines : un dossier salarié unique, le suivi des contrats, des affectations et des documents, le libre-service des employés et des outils d'administration adaptés aux rôles et aux périmètres.

## Fonctionnalités

| Module | Fonctionnalités |
| --- | --- |
| Personnel | Fiches, matricule automatique à 4 chiffres, recherche, filtres, export, historique des affectations, coordonnées et nationalité, archivage |
| Organisation | Organigramme hiérarchique, sites, postes, catégories et référentiels |
| Contrats et sorties | CDI, CDD, stage, consultant, renouvellement, conversion, période d'essai, échéances, retraites, sorties et génération de contrats Word |
| Rémunération et documents | Historique des rémunérations, documents privés et versionnés, liens signés, appréciations confidentielles |
| Demandes | Voyages, consultation des agences, demandes d’heures supplémentaires et de journaliers (Superviseur ou Manager → HOD → COO). Voir [la recette Demandes](docs/demandes.md). |
| Libre-service | Mon profil, demandes de modification de coordonnées et d'attestations de travail ou de congé |
| Comptes et accès | Invitations individuelles ou groupées, demandes d'accès RH vers IT, rattachement compte–dossier, rôles, périmètres et MFA |
| Pilotage | Tableaux de bord RH, exports CSV/Excel, alertes, journal d'audit et accès aux documents |
| Intégrations | API REST en lecture seule, clés limitées par niveau et site, documentation Swagger |

L'interface propose le français et l'anglais (certains écrans et documents métier restent en français). Le menu du compte, à droite de la cloche de notifications, regroupe l'avatar à initiales, le nom, l'e-mail, le rôle affiché et la déconnexion, sur ordinateur et téléphone.

**Limites actuelles :** la simulation Excel/CSV reste sans écriture. La DRH peut ensuite confirmer une création transactionnelle de nouveaux dossiers avec le script 18. Les alertes en cloche sont générées en base ; les notifications par e-mail sont mises en file d'attente et nécessitent un service d'envoi configuré. Les invitations et la réinitialisation du mot de passe utilisent Supabase Auth : leur réception dépend de la configuration e-mail et d'adresses réelles.

## Dossier salarié et pilotage RH

Depuis la fiche salarié et les rubriques métier, la DRH peut gérer les informations complémentaires, structurer groupes et sociétés, suivre les effectifs, préparer des contrats et avenants, contrôler les pièces et comparer deux périodes. Le salarié retrouve ses signatures internes et références autorisées dans Mon profil. Voir [le guide HCM](docs/hcm.md) pour les limites, la configuration de Vault et les traitements privés facultatifs OCR et SMTP. Les sociétés partagent le même périmètre administratif.

**Demandes et approbations** regroupe les accès aux demandes de coordonnées, d’attestation et de compte, aux contrats à valider et aux départs, selon les droits de chacun. Chaque circuit conserve ses propres habilitations.

Après sauvegarde, appliquer les deux scripts 18 et les deux scripts 19 avant le script 20-dossier-unique.sql, puis déployer l’interface correspondante en recette.

## Module 05 · Départs

Dans la fiche salarié → Contrats et sortie, la DRH prépare le dossier puis une autre DRH le valide. IT, le responsable hiérarchique et la paie donnent chacun leur quitus. Le script 19 active une tâche pg_cron de sortie et de retrait des rôles FabriRH après le dernier jour travaillé. Voir [les procédures de départ](docs/guide-utilisation.md) et [la configuration SQL](docs/sql-manuel/README.md) avant activation.

## Architecture

- Frontend et serveur : TanStack Start (React 19, Router et Query), Vite, Nitro ; Tailwind 4 et composants shadcn/ui/Radix ; Recharts.
- Données et identité : Supabase (PostgreSQL, RLS, Storage privé, Auth et MFA).
- `src/routes/_authenticated/` : écrans de l'application connectée ; `src/components/app-shell.tsx` et `account-menu.tsx` : navigation et compte utilisateur.
- `src/lib/` : règles métier, permissions, traductions, fonctions serveur et API ; `src/integrations/supabase/` : clients et types générés.
- `drizzle/migrations/` et `docs/sql-manuel/` : schéma, politiques de sécurité et évolutions complémentaires.
- `src/test/`, tests colocalisés et `supabase/tests/` : tests applicatifs et SQL.

Le projet est autonome, sans dépendance de déploiement à Lovable.

## Installation locale

Prérequis : Git, Node.js 22.12+ et npm ; ou Bun. Un projet Supabase est nécessaire pour utiliser les données et l'authentification. `psql` est nécessaire pour exécuter les scripts SQL.

```sh
git clone https://github.com/MenendezON/fabrirh.git
cd fabrirh
npm ci
cp .env.example .env.local
# Renseigner les valeurs Supabase selon docs/hebergement.md.
npm run dev
```

L'application est accessible localement sur `http://localhost:8080`. Avec Bun, utilisez `bun install` puis `bun run dev`. Ne mélangez pas les gestionnaires de paquets sans nécessité.

## Configuration

Ne versionnez jamais `.env.local` ni les clés privées. Copiez le fichier `.env.example` et configurez également l'environnement de l'hébergeur.

| Variable | Où | Rôle |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | navigateur / build | URL publique du projet Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | navigateur / build | clé publique publishable (ou anon historique) |
| `VITE_SUPABASE_PROJECT_ID` | navigateur / build | identifiant du projet |
| `SUPABASE_URL` | serveur | URL Supabase utilisée par les fonctions serveur |
| `SUPABASE_PUBLISHABLE_KEY` | serveur | clé publique pour contrôler les sessions |
| `SUPABASE_SERVICE_ROLE_KEY` | serveur uniquement | clé privilégiée pour les invitations, réinitialisations, API et opérations autorisées ; contourne la RLS |
| `DATABASE_URL` | outil SQL / développeur | chaîne de connexion PostgreSQL privée |
| `VITE_SITE_URL` | facultatif | adresse canonique publique |
| `VITE_PLAUSIBLE_DOMAIN`, `VITE_PLAUSIBLE_SRC` | facultatif | mesure d'audience après consentement |

## Base de données

**Nouvelle base uniquement :** appliquer les migrations et scripts complémentaires dans l'ordre, puis les tâches planifiées :

```sh
# DATABASE_URL doit être défini dans l'environnement local, jamais dans Git.
sh supabase/apply-all.sh
```

Pour une base de démonstration jetable uniquement : `WITH_DEMO=1 sh supabase/apply-all.sh` (40 employés fictifs). Les scripts complémentaires vont de `01-colonnes.sql` à `19-departs.sql`, puis `25-securite-production.sql` et `26-index-production.sql`. Les numéros 20 à 24 sont réservés à la branche dev. Le script 08 doit être validé avant le 09, car il ajoute une valeur d'énumération.

**Base existante :** sauvegarder, comparer les migrations déjà appliquées et exécuter seulement les scripts manquants ou corrections validés, dans l'ordre. Ne pas relancer toute l'initialisation en production. Voir `docs/sql-manuel/README.md` et `docs/hebergement.md`. Le script 17 rétablit la lecture de `v_employee_current` pour le rôle serveur `service_role`, sans donner de nouveaux droits RH à l'admin IT.

Créer le premier compte depuis Supabase Auth (invitation ou ajout contrôlé). Le déclencheur attribue `admin_it` et `drh` si aucun admin IT actif n'existe ; le dossier associé reçoit le rôle employé. L'inscription publique doit rester désactivée. Configurer les URL de redirection et le MFA avant l'ouverture aux utilisateurs.

## Vérifications et tests

```sh
npm run test:sql             # PGlite en mémoire, sans accès à la production
npm test                     # Vitest : règles métier, UI, routes, permissions, import et sécurité
npx tsc --noEmit             # TypeScript
npm run lint                 # ESLint
npm run build                # build de production
```

Avec Bun : `bun run test`, `bunx tsc --noEmit`, `bun run lint`, `bun run build`.

Les tests SQL du dossier `supabase/tests/` couvrent les rôles, les règles, les notifications et les scripts complémentaires. Pour tester l'intégralité sur un **PostgreSQL local jetable**, voir `supabase/tests/local/README.md` et `sh supabase/tests/local/run-all.sh`. Attention : ce script supprime et recrée la base de test `fms_test` par défaut. Ne jamais le lancer contre un projet de production.

L'état des tests locaux ne remplace pas la recette sur un vrai projet Supabase : MFA, Storage, réception d'e-mails et politiques RLS doivent être vérifiés avec des comptes de test. La checklist `docs/recette.md` sert de référence.

## Sauvegarde et restauration

Sauvegarder avant une migration, une reprise de données ou un déploiement impliquant le schéma ; organiser une sauvegarde régulière selon la politique interne. Protéger les données RH et les secrets.

1. Base : utiliser les sauvegardes du projet Supabase (selon le plan), ou un dump PostgreSQL adapté au périmètre (`pg_dump "$DATABASE_URL" --format=custom --no-owner --file=fabrirh-sauvegarde.dump`, connexion dédiée et droits vérifiés). Ce dump doit rester dans un espace privé.
2. Documents : sauvegarder séparément les fichiers du bucket privé `employee-documents` et conserver leur correspondance avec les métadonnées PostgreSQL.
3. Conserver les archives chiffrées et restreindre leur accès. Tester la restauration sur un environnement isolé avant tout incident.
4. Restauration : sélectionner une sauvegarde cohérente, rétablir la base, les comptes Auth et les fichiers selon la procédure Supabase et la compatibilité du projet cible. Ne pas exécuter de restauration destructive sur le projet actif sans plan de reprise validé.
5. Reconfigurer les variables et les secrets de l'environnement cible, les URL Auth, les politiques RLS et les tâches. Vérifier connexion/MFA, effectifs, droits, documents et parcours de recette.

## Déploiement

Vercel, Netlify ou serveur Node via Nitro. Les variables publiques doivent être disponibles à la compilation et les secrets côté serveur au runtime. Déployer la version validée du dépôt ; une fusion GitHub ne confirme pas à elle seule qu'un déploiement ou une migration a réussi. Consulter `docs/hebergement.md`.

## Documentation

| Document | Contenu |
| --- | --- |
| `docs/guide-utilisation.md` | Guide opérationnel (également dans Guide d'utilisation) |
| `docs/recette.md` | Tests d'acceptation par module et par rôle |
| `docs/api.md` | API, clés et intégrations |
| `docs/hebergement.md` | Installation, configuration Auth, déploiement et e-mails |
| `docs/qualite-web.md` | Accessibilité, confidentialité, sécurité et performance |
<<<<<<< HEAD
<<<<<<< HEAD
<<<<<<< HEAD
| `docs/sql-manuel/README.md` | Inventaire des scripts SQL 01 à 19, 25 et 26 et procédure |
=======
| `docs/sql-manuel/README.md` | Inventaire des scripts SQL 01 à 23 et procédure |
>>>>>>> d43b6b1 (Relier les demandes de journaliers aux départements et responsables de l’organigramme, préciser la portée des unités)
=======
| `docs/sql-manuel/README.md` | Inventaire des scripts SQL 01 à 24 et procédure |
>>>>>>> b84cdd6 (Déplacer le responsable hiérarchique vers Poste et lister tous les responsables directs pour HOD et COO)
=======
| `docs/sql-manuel/README.md` | Inventaire des scripts SQL 01 à 20 et procédure |
>>>>>>> 6d5059d (Unifier la fiche salarié et intégrer les fonctions HCM aux rubriques métier et aux validations)
| `supabase/tests/local/README.md` | Tests SQL locaux isolés |
| `src/routes/README.md` | Conventions de routage |
| `AGENTS.md` | Règles de collaboration et de développement |
| `roadmap.md` | État des fonctionnalités et travaux restant à valider |

Dans l'application, le menu **Documentation** est réservé à l'administrateur IT ; le **Guide d'utilisation** est accessible aux utilisateurs connectés disposant d’un accès actif.
