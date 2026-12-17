# Routes — Fabri RH

TanStack Start utilise le routage par fichiers. `src/routeTree.gen.ts` est généré automatiquement : ne jamais le modifier à la main.

## Organisation actuelle

| Fichier / dossier | URL ou rôle |
| --- | --- |
| `__root.tsx` | Layout racine et fournisseurs communs (préserver `<Outlet />`) |
| `index.tsx`, `auth.tsx`, `mfa.tsx`, `reset-password.tsx` | Pages publiques et parcours d'identité |
| `_authenticated/route.tsx` | Garde des pages connectées et shell commun avec navigation, cloche et menu du compte |
| `_authenticated/accueil.tsx`, `mon-profil.tsx` | Accueil et libre-service |
| `_authenticated/employes/`, `organigramme.tsx`, `contrats/` | Personnel, organigramme et suivis des contrats |
| `_authenticated/demandes-acces.tsx`, `demandes-coordonnees.tsx`, `demandes-attestations.tsx` | Workflows de demande et validation |
| `_authenticated/utilisateurs.tsx`, `permissions.tsx`, `parametres.tsx`, `journal.tsx`, `acces-documents.tsx` | Administration et audit |
| `_authenticated/api-cles.tsx`, `api-docs.tsx`, `documentation.tsx`, `aide.tsx` | Intégrations et documentation |
| `api/v1/` | Routes serveur de l'API REST en lecture seule |

## Conventions

- `index.tsx` définit la page de la route parent ; `$employeeId.tsx` définit un segment dynamique (`/employes/:employeeId`). Utiliser `$`, pas des accolades Next.js.
- Un segment commençant par `_` permet un layout sans segment d'URL ; `_authenticated` ne figure pas dans les liens publics.
- Les pages connectées utilisent les contrôles d'authentification/MFA ainsi que `RequirePermission`/`RequireRole` si nécessaire. La base et les fonctions serveur vérifient les droits : un lien masqué ne protège pas une ressource.
- Les appels privilégiés restent dans les fonctions serveur, jamais dans les composants client. Pour l'API, utiliser l'authentification par clé et appliquer le niveau et le périmètre à la ressource.
- Le menu de la session et la cloche sont dans `AppShell`. Ne pas les dupliquer dans les pages. Le guide d'utilisation est lu depuis `docs/guide-utilisation.md?raw` par `aide.tsx` ; la documentation IT est rendue depuis le catalogue de `documentation.tsx`.
- Créer les nouvelles pages dans ce dossier, pas dans `src/pages/` ou `app/layout.tsx`. Vérifier la génération de l'arbre avec le build et `src/test/app-routing.test.tsx`.
