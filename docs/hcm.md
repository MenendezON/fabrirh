# HCM · mise en service et périmètre

## Base et habilitations

Après sauvegarde, appliquer les deux scripts 18 et les deux scripts 19 avant le script 20-dossier-unique.sql, puis déployer l’interface correspondante en recette.

1. En recette isolée, sauvegarder puis appliquer `docs/sql-manuel/18-hcm.sql` après les scripts 01–17. Le script crée les RPC, un schéma privé, le suivi des responsables et un premier instantané. Garder `hcm` hors des schémas PostgREST exposés. Ne pas donner accès aux tables internes aux utilisateurs web.
2. Régénérer les types Supabase depuis la base de recette et comparer les trois signatures RPC ajoutées à la main. Contrôler les droits RLS et les rôles cumulés, y compris MFA.
3. Pour la banque, créer dans Supabase Vault un secret aléatoire fort nommé `hcm_bank_key` de 32 octets au minimum. Ne jamais le saisir dans un fichier versionné ni le remplacer sans rechiffrer toutes les versions et valider la restauration. La création et la révélation exigent AAL2. Le compte est chiffré par pgcrypto, seuls la banque et les quatre derniers caractères sont visibles en liste. La révélation crée une version de consultation. Protéger les journaux HTTP et SQL contre la collecte des corps de requêtes.
4. La DRH avec droits globaux de lecture et de modification des employés accède aux fiches HCM selon les ressources accordées. Les fiches utilisent les droits globaux de consultation et modification du domaine, ou de création documentaire pour les règles et partages. Le salarié ne reçoit que ses propres textes approuvés ou signés et références partagées autorisées. Aucune habilitation supplémentaire ne découle d’une simulation ou délégation.
5. Tester avec deux comptes DRH distincts et un salarié fictif. En cas d’incident, revenir au client antérieur et révoquer l’exécution des trois RPC pour authenticated. Conserver les versions, le secret et les sauvegardes. La restauration d’un import validé demande un rapprochement métier.

## Parcours et limites

- **Personnel.** Ouvrir directement la fiche dans Personnel. Les coordonnées d’urgence historiques sont consultables. Enregistrer une fiche par nouveau contact, personne à charge, titre de séjour ou compte. Les fiches complètent le dossier de base. Elles ne remplacent pas les données sociales, contrats ou affectations historiques.
- **Organisation.** Dans Organisation et organigramme, créer le groupe, la société, le centre de coûts et la fiche de poste liée à un intitulé existant. Depuis Poste dans la fiche salarié, rattacher la fiche de poste à l’affectation courante. Ce lien ne crée aucune mutation. Pour les anciennes lignes à rapprocher, vérifier d’abord l’intitulé sur la fiche de poste, puis réenregistrer le lien salarié après contrôle. Les liens sans correspondance sont exclus des effectifs rattachés. La vue des effectifs compte uniquement les salariés en poste rattachés à ces fiches. C’est une consolidation multi-entreprises dans une même organisation RH. Les sociétés ne sont pas des locataires isolés. Les droits existants de FabriRH demeurent applicables.
- **Hiérarchie.** L’historique débute à la migration et porte sur les responsables directs. La vue présente les chaînes hiérarchiques à la date choisie. Les simulations changent un rattachement en aperçu. La délégation datée du dossier sélectionné réaffecte visuellement ses subordonnés directs. Elle ne délègue ni la signature ni les permissions. Le rattachement réel reste celui de la fiche employé.
- **Contrats.** Rédiger des clauses et des expressions obligatoires. Sélectionner le contrat de référence, insérer les clauses puis soumettre le texte intégral. La conformité contrôle la présence des expressions sans distinction de casse à la soumission. Un autre responsable DRH valide ou renvoie le document. Le salarié confirme dans Mon profil. La signature interne enregistre compte, heure, version et empreinte SHA-256 du contenu approuvé. Elle ne comprend ni certificat qualifié ni horodatage tiers. L’impression permet d’enregistrer un PDF local. Un avenant signé ne modifie pas automatiquement les dates ou salaires de la base historique.
- **Documents.** Une règle par type obligatoire est recommandée. La présence est vérifiée sur le type officiel et l’expiration. Un mot ou groupe de mots présent dans le nom ou le texte indexé attribue une étiquette calculée sans reclasser le fichier source. La date de révision suit les mois de la règle ou les mois du type, à partir de la date de pièce ou du dépôt. Pas de purge automatique des originaux. Le partage crée une référence dans Mon profil et respecte les droits du volet Documents. Les pièces confidentielles sont exclues du partage et de l’index.
- **Historique.** À chaque modification HCM, un nouvel état conserve l’auteur et l’heure. Ouvrir Toutes les versions pour inclure les archives. Le journal existant reste la source sur les tables historiques. Aucun rattrapage rétroactif.
- **Import.** Employés → Importer → simulation → confirmation DRH. Le lot de 1 à 500 nouveaux salariés utilise les lignes normalisées du modèle, avec contrats, rémunérations renseignées, affectation initiale, sites et sortie éventuelle. Corriger toutes les alertes avant confirmation. Utiliser des référentiels sans ambiguïté. Les matricules numériques courts sont complétés sur quatre chiffres. Un doublon ou une contrainte SQL en échec annule le lot. Pas de fusion ni de modification d’une fiche existante. Vérifier les matricules après une perte de connexion avant toute nouvelle tentative.

## Indicateurs

Renseigner une mesure par unité et date avec le nom de l’unité, les heures prévues et perdues, les quantités produites et les montants FCFA. Les valeurs sont additives. Corriger une mesure au lieu de la ressaisir. L’unité facultative d’un rapport doit correspondre au nom de l’unité organisationnelle. Les affectations sont appréciées à la fin de période. Comparer deux intervalles inclusifs.

| Indicateur | Méthode |
| --- | --- |
| Effectif | Contrats actifs, salariés distincts non archivés, hors sorties à la date |
| Turnover | Sorties de la période / moyenne des effectifs initial et final × 100 |
| Absentéisme | Heures perdues / heures prévues × 100 |
| Productivité | Unités produites / heures prévues diminuées des absences |
| Masse et moyenne | Dernier net mensuel connu par salarié à la clôture, valeurs indisponibles si une rémunération manque |
| Recrutement et formation | Sommes des coûts saisis |
| Écart | Réalisé moins budget |

Les chiffres sur les salaires sont des estimations mensuelles nettes. Les charges employeur et la paie réellement versée ne sont pas intégrées. Une valeur manquante ou une division par zéro produit un tiret.

## Tâches privées facultatives

Utiliser un hôte de confiance isolé, Python 3.11+, psycopg 3, des connexions TLS et un compte SQL de service dédié par tâche. Fournir `HCM_WORKER_DSN` par gestionnaire de secrets. Ne jamais utiliser le compte de l’application web. Configurer les droits minimaux et la lecture inter-dossiers uniquement pour ce service. Les tâches sont inactives tant qu’aucune planification externe ne les lance.

- `python3 scripts/hcm_worker.py index` lit un miroir local privé en lecture seule du bucket employee-documents, racine `HCM_PRIVATE_MIRROR`, mêmes chemins que storage_path. Installer Poppler et Tesseract avec données françaises (`OCR_LANG=fra`). Restreindre mémoire, CPU, accès réseau et répertoire temporaire du processus. Le compte lit les métadonnées documents, appelle is_confidential_document_type et maintient hcm.ocr. Les PDF sont limités aux 50 premières pages et les textes à 100 000 caractères. Seules les pages sans texte sont passées à l’OCR. Lancer après synchronisation et régulièrement pour retirer les index obsolètes.
- `python3 scripts/hcm_worker.py reports` envoie le mois civil précédent au créateur DRH confirmé, après contrôle de ses droits globaux. Configurer SMTP_HOST, SMTP_PORT (465), SMTP_FROM, SMTP_USER, SMTP_PASSWORD pour SMTP sur TLS. Le compte lit hcm.latest, les tables des rôles et permissions, profils et colonnes nécessaires de auth.users, exécute hcm.metrics avec lecture des données sources et utilise hcm.deliveries. Restreindre aux boîtes internes autorisées. Tester avec un SMTP de capture. Planifier le premier jour du mois en heure de Dakar, puis relancer sur échec. Le couple rapport/mois limite les doublons. Vérifier le relais avant de relancer en cas de coupure après acceptation SMTP.

## Vérifications

Après `npm ci`, lancer `npm run test:sql` depuis la racine. PGlite est inclus dans les dépendances de développement. Ce banc utilise uniquement une base embarquée, les stubs du projet et un Vault fictif. Il saute pg_cron et rejoue les quatre scripts 18 et 19 puis exécute les suites historiques. Ne jamais exécuter directement les fixtures sur un vrai projet. Lancer aussi `npx vitest run src/hcm/model.test.ts`. Une recette sur Supabase isolé reste requise pour le stockage, les secrets, les sessions et les envois.

## Validation contractuelle

Le suivi des départs se trouve dans **Administration du personnel → Gestion des départs** (`/departs`). La fiche salarié et la page de suivi utilisent le même dossier et les mêmes droits. Voir la section 14 du [guide](guide-utilisation.md).

**Demandes et approbations** regroupe les accès aux demandes de coordonnées, d’attestation et de compte, aux contrats à valider et aux seules validations et quitus de départ en attente de votre intervention. Chaque circuit conserve ses propres habilitations. Ouvrir le contrat depuis la file et vérifier le texte dans la fiche. La signature interne conserve une version du texte. Elle ne modifie pas automatiquement les conditions du contrat de référence.
