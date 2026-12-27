# Demandes FabriRH

## Installation sur un environnement de recette isolé

1. Sur une base neuve, suivre [l’ordre des migrations et des scripts complémentaires](sql-manuel/README.md) jusqu’au script 33. Sur une base existante, comparer les définitions et appliquer uniquement les écarts validés. Garder le schéma `demandes` privé et régénérer les types en recette.
2. Vérifier les rattachements profiles.employee_id et employees.manager_id et les rôles actifs. Les RPC travaillent directement sur la même source que l’API employés, sans distribuer de clé API au navigateur. Une absence de manager bloque la soumission voyage.
3. Dans /demandes, le DRH associe les trois titulaires et les deux intérimaires à leurs profils internes. Réserve signifie aucun accès de gestion. Activer et désactiver manuellement les intérims. Enregistrer une adresse de confiance par agence. La désactivation bloque aussi les liens en cours. Ne pas réattribuer une adresse à un tiers.
4. **Envoi aux agences à vérifier séparément.** Le dépôt contient les demandes de voyage et la file `demandes.travel_mail`. Il ne fournit ni le script `supabase/travel-cron.sql` ni le gestionnaire HTTP `/api/travel`. Avant de programmer un envoi, identifier le service externe chargé de traiter la file, contrôler son authentification et tester la réception sur une boîte maîtrisée. Le traitement des bons de journaliers ne traite pas les voyages.
5. Si le service de consultation des agences est installé, vérifier les règles suivantes en recette. Les liens de connexion sont personnels à une boîte agence et une consultation, réutilisables sept jours. Toute personne disposant du lien peut agir pour cette agence. Ne pas transférer. Renvoyer le lien invalide le précédent. Aucun compte RH externe. Les journaux identifient la boîte agence et non la personne physique. Les échecs d’envoi sont réessayés après 30 minutes. L’acceptation par le prestataire ne prouve pas la réception. Surveiller les erreurs, les envois et les doublons éventuels après expiration de l’idempotence chez le prestataire.

## Recette avec données fictives

- Lancer le test src/test/travel-form.test.tsx, le contrôle TypeScript, le build et les tests SQL du dépôt. Tester en français et anglais.
- Demandeur avec manager actif → soumission → notification du seul manager. Tester le refus motivé, le hors périmètre, le double clic et l’auto-approbation.
- Après accord, sélectionner deux ou trois agences. Contrôler le résumé sans motif RH, passeport ni bénéficiaire. Vérifier le refus des liens falsifiés et l’absence des autres devis dans les réponses réseau.
- Une offre finale en FCFA par agence. La direction peut choisir dès deux offres même si une troisième est attendue. Tester le blocage à une offre, sans commentaire et avec une offre d’une autre consultation. Le choix clôt les soumissions. Seule l’agence retenue reçoit l’achat et le bénéficiaire. Elle confirme la date d’émission et ses commentaires. Aucun billet ou passeport n’est stocké.
- Vérifier les traces dans le dossier et audit_log. Contrôler le passage de réserve à actif et les plafonds 3 + 2. Les comptes sans profil salarié ne sont pas proposés pour la gestion.
- Manager → heures sur un ou plusieurs subordonnés directs → décision de gestionnaire_rh ou drh. Vérifier le rejet d’un salarié d’une autre équipe côté RPC. Ce circuit RH est provisoire.
- Tester les accès concurrents et la charge avant ouverture aux 700 utilisateurs. Pas de reprise des lignes du classeur. Pour la production, valider le traitement des données par le prestataire de messagerie et le mode de connexion par lien.

## Navigation

**Demandes et approbations** regroupe les accès aux demandes de coordonnées, d’attestation et de compte, aux contrats à valider et aux seules validations et quitus de départ en attente de votre intervention. Chaque circuit conserve ses propres habilitations.

Pour les sorties, ouvrir **Administration du personnel → Gestion des départs**. La DRH peut ouvrir un dossier sur cette page ou depuis **Fiche salarié → Contrats et sortie**. Dans **Demandes et approbations**, chaque intervenant retrouve uniquement les validations et quitus qui lui restent à traiter. Un contrôle rouvert réapparaît. Les dossiers terminés restent consultables dans la gestion des départs selon les droits.

## Demandes de journaliers

Après le script 20, appliquer le script 21 puis le 22 dans deux transactions distinctes. Appliquer ensuite les scripts 23 et 24 dans cet ordre. Attribuer Superviseur via Utilisateurs. Ce rôle seul ne donne aucun accès aux dossiers RH. Le script 22 bloque les nouvelles insertions de journaliers dans le circuit RH. Après le 32, le script 33 exclut ces anciens dossiers des listes et des décisions, sans supprimer ni convertir les données. Le circuit HOD et COO reste indépendant.

- Vérifier avec trois comptes actifs distincts. Vérifier que les deux listes affichent chaque responsable direct en poste ayant au moins un collaborateur actif, quelle que soit son unité. Un compte actif suffit pour valider une demande à laquelle le responsable a été nommé, même sans rôle Manager ou Direction. Sélectionner une personne sans compte actif et vérifier que le motif du blocage apparaît avant l’envoi. Vérifier qu’une seule journée est valide et que les dates inversées bloquent la soumission, y compris après un retour. Les deux choix sont indépendants du département demandé. Les demandes antérieures au script 23 conservent leur circuit jusqu’à une nouvelle soumission.
- Refuser au HOD, corriger et soumettre. Valider au HOD puis refuser au COO. Vérifier que la correction suivante retourne au HOD. Contrôler les versions et les motifs dans Historique.
- Vérifier qu’un tiers ne peut ni lire ni valider, qu’un double clic ne valide pas deux étapes et que le demandeur ne peut pas s’approuver. Les dossiers sont visibles par le demandeur et les deux responsables actuellement désignés. Le suivi se fait dans l’application.

### Notifications des journaliers

Après les migrations 01 à 26, appliquer le script 27. Seuls les nouveaux événements déclenchent des alertes dans la cloche. La notification est enregistrée avec la décision, une seule fois par destinataire et par révision. Un refus du HOD ou du COO avertit le demandeur. Le HOD reçoit une nouvelle alerte après correction. Les commentaires restent dans le dossier soumis aux droits d’accès. Le courriel du prestataire est traité séparément après prise en charge.

### Voyages à plusieurs bénéficiaires

Le script 28 utilise pgcrypto et Supabase Vault. Vérifier la présence de la clé `travel_passport_key` dans Vault. Si la fonction de création automatique est indisponible, créer ce secret aléatoire de 32 caractères minimum avant le premier voyage. Ne jamais remplacer la clé sans rechiffrer les dossiers existants. Sans clé, la soumission échoue.

En recette, appliquer le script deux fois et exécuter `npm run test:sql`. Tester deux bénéficiaires, un retour motivé, une correction, le rejet d’une décision périmée puis une annulation. Vérifier que les numéros sont absents du dossier courant et de l’historique. Le gestionnaire actif hors demandeur peut les consulter après validation et avant émission. Chaque consultation est journalisée. L’annulation supprime les numéros. Définir une politique de purge des voyages terminés avant ouverture en production.

### Référentiel des villes aéroportuaires

La liste se charge au premier accès à un champ de trajet. Elle utilise les données publiques [OurAirports](https://ourairports.com/data/) issues du fichier airports.csv distribué avec `@cyanheads/ourairports-mcp-server@0.3.3`. Pour actualiser la liste, télécharger le CSV OurAirports et exécuter `python scripts/airport-cities.py airports.csv` depuis la racine, puis tester et versionner le fichier généré.

Le script regroupe les municipalités identiques dans un même pays et conserve les codes IATA. En l’absence de municipalité, il utilise le nom de l’aéroport. Il inclut les petits, moyens et grands aéroports et les bases d’hydravions. Il exclut les sites fermés, héliports et bases de ballons. La présence dans cette liste ne garantit pas de desserte commerciale.

### Accès à la recherche de bénéficiaires

Le script 31 conserve le contrôle MFA et exige un profil actif avec rôle actif. La recherche est ouverte aux salariés en poste et aux comptes ayant déjà le droit de lecture global des employés. Elle renvoie uniquement les noms des salariés en poste. Si l’accès est refusé, vérifier la session, puis le rattachement RH. La soumission exige toujours une fiche active et un supérieur.

### Bons de travail

1. Sur la base de recette, appliquer `32-execution.sql` après les scripts précédents. Le script crée le compartiment privé `request-files`, les règles de stockage, la configuration RH et les fonctions du traitement. Ne pas exposer le schéma `demandes` à PostgREST.
2. Installer Python 3.11 ou supérieur, `psycopg[binary]` version 3 et `reportlab` version 4 dans un environnement privé. Installer Poppler pour le test PDF. Exécuter `python -B scripts/test_work_orders.py` sans adresse réelle, puis `npm run test:sql`.
3. Créer un compte PostgreSQL technique dédié sans privilège d’administration ni accès direct aux tables. Accorder à ce seul compte les droits ci-dessous. Remplacer le nom par celui du compte créé.

```sql
grant usage on schema demandes to fabrirh_worker;
grant execute on function demandes.next_order(), demandes.complete_order(uuid,bytea,boolean) to fabrirh_worker;
```

4. Définir côté serveur uniquement `WORK_ORDER_DSN` (connexion PostgreSQL chiffrée), `WORK_ORDER_FROM` (expéditeur vérifié Resend) et `RESEND_API_KEY`. Planifier `python scripts/work_orders.py` toutes les minutes sur un serveur privé. Le processus traite au maximum 20 opérations par passage. Ne pas l’exécuter sur une base réelle pendant les tests. Le script SQL seul ne génère ni PDF ni courriel.
5. Dans **Demandes de journaliers → Point focal et prestataire**, la DRH enregistre une boîte de recette, un tarif, le point focal et les remplaçants. Contrôler les demandes historiques déjà approuvées avant toute prise en charge. La configuration complète les dossiers sans bon. Les bons déjà numérotés conservent leur tarif et leur destinataire.
6. Vérifier le PDF à l’accord du COO, l’absence d’envoi avant prise en charge et la réception du seul PDF après celle-ci. Vérifier ensuite une annulation acceptée. L’état « transmis » indique l’acceptation par Resend. Contrôler les rejets chez le fournisseur. Les reprises utilisent la même clé par dossier et opération. Après huit échecs espacés de cinq minutes, vérifier la livraison et la cause avec l’exploitant avant de réinitialiser les tentatives. Surveiller le code de sortie du processus et les lignes en échec dans `demandes.work_orders`.
7. Tester sur Supabase Storage les types autorisés, le plafond de taille, le refus d’accès d’un tiers et la révocation après désactivation. Définir une politique de conservation et de contrôle antivirus avant ouverture aux fichiers réels.

Pour un nouveau formulaire, intégrer `DraftTools` et `RequestFiles`. Relier les fichiers dans la transaction de soumission avec `demandes.finish_draft`, définir les droits de lecture dans `demandes.file_access` et les transitions d’annulation dans la fonction métier. Un nouveau type ne bénéficie d’aucun accès implicite à un dossier soumis.

Pour la planification des bons et les essais de messagerie, voir [la procédure de livraison](livraison-2026-12.md#bons-de-travail).
