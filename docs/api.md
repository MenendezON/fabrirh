# API de lecture — Gestion du personnel

API REST **en lecture seule** pour les applications internes (paie, pointage…). Gérée par l'administrateur IT dans l'application : menu **API et clés**.

Adresse de base : `https://<adresse-de-l-application>/api/v1`

> Pour tester les requêtes, l'administrateur IT dispose d'une page Swagger : menu **Documentation API**.

## Authentification

Une clé par application, au format `fms_xxxxxxxx_…`, transmise à chaque appel :

```
Authorization: Bearer fms_xxxxxxxx_…
```
(ou en-tête `X-API-Key`). La clé n'est affichée qu'une fois, à sa création. Seuls son préfixe d’identification et son empreinte SHA-256 sont conservés, pas la clé en clair. Une clé peut être révoquée à tout moment et être limitée à un site. Elle **expire obligatoirement** (365 jours au plus, paramètre `api_key_max_days`) ; pas de prolongation : créer une nouvelle clé puis révoquer l'ancienne.

## Niveaux d'accès (cumulatifs)

| Niveau | Contenu | Usage type |
| --- | --- | --- |
| 1 — `identite` | matricule, nom, prénoms, sexe (F, M ou null), en poste, statut, poste, catégorie, unité, site principal | Pointage |
| 2 — `contrats` | + type, début et fin du contrat en cours, date de sortie ; ressource `/contracts` | Pointage avancé |
| 3 — `contact` | + téléphone, e-mail, date de naissance | Annuaire |
| 4 — `remuneration` | + salaire net mensuel en vigueur (FCFA) | Paie |

Un niveau insuffisant pour une ressource renvoie `403`. Les champs d'un niveau supérieur ne sont pas projetés dans la réponse. La clé limitée à un site filtre les employés rattachés à ce site (pas seulement ceux dont il est le site principal) ; le paramètre `site` de `/employees` ajoute un filtre sur le nom du site principal. Le champ `email` du niveau 3 est l'e-mail personnel de la fiche, pas l'adresse professionnelle d'invitation.

## Ressources

### `GET /employees`
Paramètres : `presence` = `actifs` (défaut) | `sortis` | `tous` ; `site` = nom du site principal ; `page` (1 par défaut) ; `per_page` (100 par défaut, 1000 au plus) ; `format` = `json` (défaut) ou `csv` ; `updated_since` = date ISO (seuls les employés modifiés depuis cette date — fiche, affectation, sites, contrats, sortie ou rémunération). Pour une synchronisation, combiner avec `presence=tous` afin de recevoir aussi les départs ; mémoriser la date de début de chaque synchronisation réussie et la réutiliser à la suivante. La réponse ne contient pas les fiches archivées : pour détecter un archivage dans un système destinataire, prévoir une réconciliation complète périodique. Le filtre incrémental dépend de `last_change` (script SQL 01).

```json
{ "data": [ { "matricule": "0001", "nom": "Diop", "prenoms": "Awa", "sexe": "F", "en_poste": true, "statut": "ouvrier",
              "poste": "Soudeur", "categorie": "4OS2", "unite": "Production", "site_principal": "Dakar" } ],
  "page": 1, "per_page": 100, "total": 1 }
```

### `GET /employees/{matricule}`
Un employé, mêmes champs. `404` s'il n'existe pas (ou hors du site de la clé).

### `GET /contracts` *(niveau 2 minimum)*
Paramètres : `matricule`, `page`, `per_page`, `format` (`json` ou `csv`). Champs : `matricule`, `type`, `debut`, `fin_prevue`, `fin_effective`, `duree_mois`.

## Codes de réponse

`200` succès · `400` paramètre invalide · `401` clé absente, invalide, expirée ou révoquée · `403` niveau insuffisant · `404` introuvable · `429` plus de 120 requêtes par minute par clé et par instance (en-tête `Retry-After: 60`) · `500` erreur interne · `503` filtre incrémental indisponible si la base n'est pas à jour. Le limiteur est en mémoire par instance ; il ne constitue pas une limite distribuée globale.

## Exemple

```sh
curl -H "Authorization: Bearer $FMS_API_KEY" "https://…/api/v1/employees?presence=actifs&per_page=200&page=1"
```
Parcourir les pages jusqu'à avoir lu `total` lignes (en CSV, le total est dans `X-Total-Count`). Le serveur borne `page` et `per_page` ; utiliser un entier positif explicite. En cas de 429, respecter `Retry-After`.

## Brancher des outils

- **Power BI / Excel** : `docs/exemples/powerbi-employes.pq` (Power Query, pagination comprise). Source « Anonyme », clé dans l'en-tête. Pour un rapport partagé, utiliser une clé de niveau 1 ou 2.
- **KoboToolbox** : Pour alimenter un formulaire Kobo à partir d’un fichier de référence, utiliser l’export prévu par le dépôt. Générer un CSV avec `docs/exemples/export-csv.sh` (à planifier, par exemple chaque nuit), puis le téléverser comme fichier média du formulaire pour alimenter ses listes de choix.
- **Autres outils** : tout client HTTP capable d'envoyer un en-tête `Authorization` (Python, Postman, Zapier, Make, n8n…).
- Le CSV est en UTF-8 avec BOM (accents corrects dans Excel) ; les textes commençant par `=`, `+`, `-` ou `@` sont préfixés d'une apostrophe pour éviter l'exécution de formules.

## Bonnes pratiques

- Ne jamais mettre la clé dans un navigateur, une application mobile ou un dépôt de code ; l'appeler depuis un serveur.
- Une clé par application, avec le niveau le plus bas suffisant.
- En cas de doute ou de départ d'un prestataire : révoquer, puis créer une nouvelle clé.
- Les appels identifiés par une clé reconnue sont journalisés (application, méthode, chemin, statut, nombre de lignes) et visibles dans l’écran « API et clés ». Les clés inconnues ou absentes ne sont pas rattachables à un client. Vérifier la rétention du journal (purge programmée par défaut à 90 jours).


## Dépendances et validation

L'API est implémentée dans `src/routes/api/v1/` ; l'authentification et les projections sont dans `src/lib/api/server.ts` et `keys.ts`, la spécification dans `openapi.ts`. Le déploiement requiert le script SQL 03 (clés/journal), la vue à jour (scripts 01, 07 et privilège de lecture `service_role` du script 17). La fonction serveur d'invitation n'est pas une route de l'API : les clés de lecture ne permettent pas d'inviter des employés, d'écrire ou d'accéder aux documents privés. Tester les niveaux, la portée par site, les clés expirées/révoquées et les formats à l'aide de clés de recette (checklist `docs/recette.md`).
