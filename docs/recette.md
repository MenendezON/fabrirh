# Recette RH — checklist par module

À dérouler sur un environnement de recette isolé avec des données fictives (`supabase/seed.sql`) et des adresses de test maîtrisées. Cocher, dater, noter le résultat et les réserves ; les cases ne constituent pas des tests déjà validés. Ne pas envoyer de lots d'invitations à des salariés réels pendant la recette.
Comptes nécessaires : DRH, gestionnaire RH, manager, superviseur, paie, admin IT, direction, auditeur et employé, avec plusieurs périmètres et un compte sans rôle.

Légende : **[Auto]** couvert en tout ou partie par des tests automatisés ; **[Manuel]** à vérifier à la main dans l’environnement de recette. Une simulation locale ne valide pas le réseau, la distribution e-mail ni les données de production.

## 0. Pré-requis techniques
- [ ] Installer avec `npm ci`, puis exécuter `npm audit --audit-level=high`, `npm test` et `npm run test:sql`. Vérifier la restauration locale sur données fictives. [Auto]
- [ ] `psql … -f supabase/tests/permissions.test.sql` : aucun `[ÉCHEC]`. [Manuel : nécessite une base]
- [ ] `psql … -f supabase/tests/rules.test.sql` : aucun `[ÉCHEC]`. [Manuel : nécessite une base]
- [ ] TypeScript (`npx tsc --noEmit`), ESLint et build production (`npm run build`) passent.
- [ ] Vérifier les migrations 0000–0006, scripts 01–34, dont les deux fichiers 18 et les deux fichiers 19, et tâches programmées sur le projet de recette ; vérifier le script 17 (`service_role` SELECT sur `v_employee_current`, aucun SELECT pour `anon`). [Auto : SQL `manuel-10.test.sql` / Manuel : vrai Supabase]
- [ ] Sauvegarde faite avant la recette (README → Sauvegarde et restauration) ; isoler le test de restauration.
- [ ] Vérifier les URL Auth (`/reset-password`), SMTP, et la réception réelle sur une boîte de recette ; pas d'adresse `.test` pour les tests de délivrabilité.

## 1. Connexion, MFA, session
- [ ] Connexion avec e-mail et mot de passe ; mot de passe oublié → e-mail reçu → nouveau mot de passe.
- [ ] drh / gestionnaire_rh / paie / admin_it : l'accès aux données est refusé tant que l'authentification à deux facteurs n'est pas validée.
- [ ] Déconnexion automatique après la durée d'inactivité du paramètre `session_idle_minutes`. [Auto : logique]
- [ ] Un compte sans rôle actif voit « Accès non attribué » et peut toujours se déconnecter.
- [ ] Sur bureau et téléphone (1440, 390, 320 px), l'en-tête affiche l'avatar à droite de la cloche. L'ancien bloc compte n'est plus en bas de la barre latérale/tirette. Aucun débordement horizontal de l'en-tête.
- [ ] Ouvrir Mon compte : initiales, nom si renseigné, e-mail, rôle ; vérifier le cas d'un e-mail long, d'un compte sans nom et d'un compte sans rôle. Les informations de compte sont dans le menu. [Auto : `account-menu.test.tsx`]
- [ ] Déconnexion par le dropdown : session fermée, cache et brouillons effacés, retour vers `/auth` ; aucune donnée de l'ancien compte n'apparaît au compte suivant. [Auto : action du menu / Manuel : authentification réelle]
- [ ] FR/EN modifie les libellés et persiste après rechargement ; cloche et tiroir de navigation mobile restent utilisables. Clavier : Tab, Entrée, flèches et Échap du menu.

## 2. Employés
- [ ] Création d'un employé : matricule automatique à 4 chiffres, unique, champs obligatoires et messages d'erreur.
- [ ] Doublon de matricule refusé.
- [ ] Recherche, filtres, tri, export de la liste.
- [ ] Fiche : Identité, Poste (affectations, historique, sites ; nouvelle affectation ferme la précédente), Contrats et sortie, Rémunération, Documents, Appréciations et Historique selon droits.
- [ ] Données sensibles (pièce d'identité, rémunération) masquées pour les rôles sans permission.
- [ ] Un manager ne voit que son périmètre (équipe/unité/site). [Auto : RLS en SQL]
- [ ] Aucun bouton de suppression : seul l'archivage existe.

## 3. Organigramme et référentiels
- [ ] Arbre direction → département → service → équipe ; déplacement d'une unité ; interdit de créer un cycle.
- [ ] Archivage d'une unité avec sous-unités actives refusé.
- [ ] Postes, catégories, sites, motifs de sortie : création, modification, archivage.

## 4. Contrats
- [ ] Création CDD : la date de fin = début + durée − 1 jour. [Auto : SQL]
- [ ] Durée supérieure à `fixed_term_max_months` refusée avec message. [Auto : SQL]
- [ ] Contrat qui chevauche un autre : refusé. [Auto : SQL]
- [ ] CDI : pas de durée ni de date de fin.
- [ ] Renouvellement : nouveau contrat lié au précédent (`previous_contract_id`).
- [ ] Conversion CDD → CDI.
- [ ] Écran « Échéances » : liste des fins de contrat dans les délais d'alerte par type ; filtres site/unité ; export.
- [ ] Écran « Retraites » : départs à la retraite à venir selon `retirement_age`.
- [ ] Écran « À régulariser » : CDD échus encore en poste.
- [ ] Paramètres > Alertes : la grille type d'alerte × rôle reflète les destinataires ; cocher un rôle l'ajoute, décocher l'archive (modifiable par admin_it et drh, lecture seule sinon).
- [ ] Paramètres > Règles métier : « Notifications par e-mail » est un interrupteur Activé/Désactivé (pas d'erreur « Entre 1 et … »).
- [ ] Vérifier les destinataires configurés pour chaque type d’alerte (matrice de Paramètres RH) ; contrôler les destinataires par défaut séparément.
- [ ] Notification (cloche) : une alerte est générée pour un CDD dans le délai ; après renouvellement ou sortie, vérifier le dédoublonnage et la mise à jour des suivis. [Auto : SQL]

- [ ] Période d'essai : aucune/1/2 mois, fin calculée, renouvellement unique de même durée, deuxième renouvellement refusé (script 12). [Auto : SQL]
- [ ] Vue `/contrats/essai` : filtres, fin et jours restants, alerte selon `notice_days_probation` ; ne pas supposer un lien dans le menu si absent.
- [ ] Génération de contrat Word : les quatre types, champs manquants signalés, accords selon genre, rémunération et audit ; validation du modèle avant signature.

## 5. Sorties
- [ ] Enregistrement d'une sortie avec motif : la fin du contrat en cours et de l'affectation est posée à la date de sortie.
- [ ] Deux sorties sur le même contrat refusées.
- [ ] Motif confidentiel visible uniquement des rôles autorisés.
- [ ] Réembauche après sortie : l'employé redevient actif, l'ancienneté repart de la nouvelle entrée. [Auto : SQL]

## 6. Documents
- [ ] Dépôt PDF/JPG/PNG ≤ 10 Mo ; autre format ou taille supérieure refusé.
- [ ] Nouvelle version : l'ancienne reste consultable dans l'historique.
- [ ] Ouverture : lien signé valable ~60 s, une ligne est ajoutée à « Accès aux documents ».
- [ ] Document confidentiel invisible pour les rôles non autorisés (essayer avec manager et auditeur).
- [ ] Alerte à 30 jours de l'expiration ; archivage d'un document.

## 7. Tableau de bord
- [ ] Effectif actif = nombre d'employés sans sortie (comparer à la liste filtrée « actifs »).
- [ ] Âge moyen/médian, ancienneté moyenne, répartitions (statut, contrat, site, département).
- [ ] Salaires : visibles uniquement avec la permission rémunération.
- [ ] Entrées/sorties par mois et par an ; filtres site/unité ; chaque graphique a son tableau et son export.
- [ ] Un manager voit des chiffres limités à son périmètre.

## 8. Administration
- [ ] Avec la matrice par défaut, seul admin_it peut inviter/modifier les comptes ; drh et gestionnaire_rh : consultation seule. Vérifier les fonctions serveur avec un compte sans `users:create` ou `users:edit` : refus avant lecture privilégiée.
- [ ] Utilisateurs : invitation, plusieurs rôles, périmètre, désactivation/réactivation, réinitialisation du mot de passe et du MFA.
- [ ] Permissions : seul admin_it modifie ; matrice rôles × permissions × portée ; impossible de se retirer l'administration (verrou).
- [ ] Journal d'audit : filtres date/utilisateur/table/action ; avant/après en lecture seule ; aucun bouton de modification.
- [ ] Accès aux documents : journal complet des ouvertures.

## 9. Import Excel/CSV
- [ ] Bouton Importer visible pour drh et gestionnaire_rh uniquement (page Employés).
- [ ] Simulation : aucune écriture ; rapport d'anomalies exportable.
- [ ] Valeurs non reconnues (départements, postes, catégories) : anomalies signalées ; correction du fichier/référentiel et nouvelle simulation.
- [ ] Bouton Importer : modèle Excel/CSV téléchargeable ; le modèle rempli est reconnu sans erreur de structure ; une colonne obligatoire absente est signalée.
- [ ] Aucun dossier avant confirmation. Exécution réservée à la DRH. Vérifier une création puis un lot avec doublon en fin de fichier.
- [ ] Contrôler le rejet intégral, les droits et le rapprochement des affectations, sites, contrats, salaires et sorties.

## 10. API et clés (admin_it)
- [ ] Seul admin_it voit « API et clés » ; un autre rôle qui ouvre l'adresse voit « Accès réservé » et les fonctions serveur refusent.
- [ ] Date d'expiration obligatoire ; au-delà de 365 jours (ou du paramètre `api_key_max_days`) refusée.
- [ ] Création d'une clé par niveau : elle s'affiche une seule fois ; la liste ne montre que `fms_xxxxxxxx_…`.
- [ ] Niveau 1 : `/employees` sans contrat/coordonnées/salaire ; `/contracts` → 403.
- [ ] Niveau 4 : le salaire apparaît ; niveau 3 : il n'apparaît pas.
- [ ] Clé limitée à un site : seuls les employés de ce site sont renvoyés.
- [ ] Clé révoquée ou expirée → 401 ; clé inventée → 401 ; 121 appels en une minute avec la même clé et la même instance → 429.
- [ ] `updated_since` : modifier un employé puis appeler avec une date antérieure → il est renvoyé ; avec une date postérieure → absent.
- [ ] Chaque appel associé à une clé reconnue apparaît dans le journal ; création et révocation dans le journal d'audit.
- [ ] Brancher la paie (niveau 4) et le pointage (niveau 1 ou 2) et comparer les effectifs reçus avec le tableau de bord.

## 11. Appréciations (onglet de la fiche)
- [ ] drh : voir, créer, modifier, archiver. gestionnaire_rh : voir, créer, modifier.
- [ ] manager : voit seulement les appréciations de son périmètre, sans bouton de création/modification.
- [ ] direction : voit tout, sans création/modification. paie et admin_it : aucun accès.
- [ ] Personne ne voit ses propres appréciations, manager et direction compris.
- [ ] Le journal d'audit n'affiche pas le texte du commentaire.

## 12. Champs de la fiche et genre
- [ ] Identité : saisir un e-mail professionnel (refus d'une adresse invalide) et une nationalité ; les deux apparaissent en lecture.
- [ ] Rémunération : rattacher un salaire à un contrat ; un contrat d'un autre employé n'est pas proposé.
- [ ] Documents : ajouter une description ; elle s'affiche sous le nom du fichier.

- [ ] Fiche : choisir Femme ou Homme ; la valeur s'affiche en lecture et figure dans l'export de la liste.
- [ ] Tableau de bord : le graphique « Par genre » compte Femmes, Hommes et Non renseigné selon le périmètre.
- [ ] API niveau 1 : le champ `sexe` (F ou M) est présent.

## 13. Contrôles réels après les scripts SQL manuels (`docs/sql-manuel/`)
- [ ] Déposer un PDF de moins de 10 Mo : accepté. Un fichier Word ou de plus de 10 Mo : refusé.
- [ ] Le bucket `employee-documents` est privé ; ouvrir directement l'URL d'un fichier ne donne rien.
- [ ] Remplacer un document : la nouvelle ligne porte la version 2 ; un second remplacement du même document échoue.
- [ ] `select public.generate_document_notifications();` crée une alerte pour un document expirant sous 30 jours, une seule fois.
- [ ] Créer une clé d'API avec une expiration à 400 jours : refusée par la base.
- [ ] Modifier la matrice en admin_it : accepté ; en drh : refusé ; retirer `users:edit` à admin_it : refusé.

## 14. Demandes d'accès et invitations — régression 17

- [ ] RH : ouvrir la fiche d'un employé en poste sans compte, vérifier ses e-mails, cliquer Demander l'accès. Statut en attente ; aucune création de compte. Deuxième demande en attente refusée ; annulation possible avant décision.
- [ ] Admin IT sans accès global aux employés : ouvrir Demandes d'accès ; voir uniquement les demandes autorisées, avec **nom, matricule et adresse d'invitation**, sans pouvoir consulter des champs RH confidentiels. Les coordonnées de la demande traitée ne sont pas exposées inutilement dans l'historique. [Auto : `users.functions.test.ts`]
- [ ] Session non autorisée à créer des comptes : lecture privilégiée/refus de la fonction serveur avant accès à `supabaseAdmin` ; aucune adresse RH exposée. [Auto]
- [ ] Professionnel valide et personnel valide : sélectionner le professionnel ; professionnel vide/invalide : sélectionner le personnel valide ; aucune adresse valide : indiquer explicitement l'absence d'e-mail valide et désactiver Accepter et inviter. Fiche archivée/introuvable : message distinct. [Auto : sélection et fonction serveur]
- [ ] Échec de lecture des employés : erreur explicite (pas une fausse absence d'adresse) ; ne pas envoyer ni clôturer la demande.
- [ ] Refuser une demande : statut refusé et note. Accepter avec une adresse individuelle de recette : invitation / lien vérifié puis statut accepté et historique ; en cas d'échec de liaison, ne pas marquer la demande comme acceptée. Vérifier la boîte et le lien `/reset-password` séparément.
- [ ] Utilisateurs → Inviter les employés : la simulation calcule éligibles, déjà associés, sans adresse valide. Ne crée aucun compte, n'envoie aucun e-mail. [Auto]
- [ ] Vérifier que la simulation prend en compte plusieurs pages de données si plus de 1000 employés et la lecture des comptes liés ; une erreur de lecture des comptes stoppe la préparation. [Auto : échec de lecture ; Manuel : volume]
- [ ] Si la préparation échoue, le bouton d'envoi reste désactivé, message détaillé et Réessayer. À la relance, le calcul est renouvelé.
- [ ] Inviter un employé de recette et confirmer le rattachement à la bonne fiche. Un compte déjà lié à un autre dossier n'est pas réattribué ; les compteurs de succès ne sont incrémentés qu'après lien vérifié. [Auto : refus de réattribution]
- [ ] Limite d'envoi Auth : un rapport d'arrêt/échecs est présenté ; relancer seulement après contrôle des comptes déjà associés. Ne pas provoquer un envoi massif réel.
- [ ] Connexion du compte invité : accès à Mon profil et à ses seules données ; vérifier que la matrice des autres rôles reste inchangée.

## 15. Libre-service, coordonnées et attestations

- [ ] Employé lié : Mon profil visible ; aucun dossier d'un autre employé consultable, pas d'accès à ses appréciations.
- [ ] Coordonnées : demande de correction, ancien/nouveau affichés côté RH, acceptation applique la modification ; refus laisse les anciennes valeurs ; annulation possible en attente.
- [ ] Mes attestations : onglet disponible depuis Mon profil, sélection via `/mon-profil?onglet=attestations` conservée. Demander une attestation de travail, puis une de congé avec dates facultatives ; une seule demande en attente par type.
- [ ] Annulation : confirmation puis statut Annulée ; aucune annulation d'une demande déjà traitée. Côté RH : délivrer/refuser avec message ; l'employé voit le statut et la date. Aucun PDF d'attestation n'est généré automatiquement.
- [ ] Les messages de notification de demandes et décisions d'attestation sont cohérents en FR/EN (script 16). Vérifier le texte, la décision, la période de congé et la note RH.
- [ ] Tester la cloche et la file `notification_outbox` séparément. Confirmer la réception uniquement après configuration du consommateur e-mail ; distinguer les invitations Auth de cette file.

## 16. Accessibilité et performance
- [ ] Navigation complète au clavier (Tab, Maj+Tab, Entrée, Échap) ; lien « Aller au contenu » au premier Tab.
- [ ] Focus visible partout ; boîtes de dialogue refermées par Échap, focus rendu au déclencheur.
- [ ] Contrastes : vérifier avec l'extension axe DevTools ou Lighthouse sur chaque page principale (le test automatique ne mesure pas les contrastes).
- [ ] Performance : avec ~900 employés et plusieurs milliers de lignes d'historique, mesurer chaque page principale (Employés, Contrats/échéances, Tableau de bord, Journal) : Chrome → DevTools → Performance, ou Lighthouse en navigation « Temps de chargement ». Objectif < 2 s (cache chaud, réseau Dakar).
  Relever ici : Employés … s · Échéances … s · Tableau de bord … s · Journal … s
- [ ] Erreur réseau simulée (mode hors ligne) : message compréhensible dans la langue prise en charge et bouton « Réessayer », pas d'écran blanc.
- [ ] Listes vides : message explicite, pas de tableau vide muet.

## Signature
Recette validée par : ____________  Date : ____________  Réserves : ____________

## Recette HCM sur environnement isolé

- [ ] Refuser la consultation globale au salarié, à IT et aux rôles limités. Vérifier MFA et refus après retrait des droits.
- [ ] Contrôler chiffrement et masquage bancaire, puis journal de consultation. Tester une édition concurrente et les archives.
- [ ] Créer deux sociétés et comparer effectifs, vacances, hiérarchie datée et simulation sans changement réel.
- [ ] Vérifier les dates de délégation et le refus des chevauchements.
- [ ] Refuser un avenant sans expression obligatoire et l’auto-approbation. Faire signer le bon salarié, contrôler le PDF, le refus du rejeu et du tiers.
- [ ] Essayer une pièce expirée et une confidentielle. Contrôler index OCR, règles de classement et liens autorisés.
- [ ] Rapprocher deux périodes connues, les données absentes, le destinataire et une relance sur SMTP de capture.


## Heures supplémentaires

- [ ] Script 34 en recette. Tester le brouillon, un autre département, deux bénéficiaires, un COO comme HOD, le retour motivé, la nouvelle soumission et l’annulation. Vérifier les liens de la cloche.
- [ ] Après accord HOD, contrôler les accès RH et Paie. Importer un fichier de test de la pointeuse, tester un doublon, une absence et un passage à minuit vers un jour férié.
- [ ] Après contrôle RH, vérifier sur une base de 480 minutes que 10 h à 15 000 donnent 18 750 et 4 h à 7 500 donnent 3 750 FCFA dans la même demande. Vérifier la saisie manuelle hors forfait, les exports et la confidentialité des montants.

## Départs · script 19

- [ ] Ouvrir **Administration du personnel → Gestion des départs** (`/departs`). Contrôler les droits du créateur, de la seconde DRH et des intervenants IT, manager et paie. Vérifier que la fiche et le suivi affichent le même salarié, le même dernier jour travaillé et le même état.

- [ ] Base isolée uniquement. Préparer deux comptes DRH, un manager, IT, paie et un salarié fictif. Vérifier MFA et périmètre, refus de l’auto-approbation, de la lecture du motif et du solde par le manager.
- [ ] Tester les trois motifs, la référence de retraite obligatoire, le refus d’une seconde procédure, l’annulation motivée et une échéance future.
- [ ] Contrôler le passage pg_cron après minuit à Dakar, la clôture des contrats et affectations, le retrait des rôles et le refus du libre-service dans une session déjà ouverte. Rejouer sans doublon.
- [ ] Vérifier le dernier administrateur, le blocage si nouveau contrat, la réembauche et le rétablissement manuel des seuls droits autorisés.
- [ ] Refuser l’archivage incomplet. Relever une réserve après quitus, compléter puis archiver. Contrôler la date de revue, le certificat sans données sensibles et l’impression mobile.
- [ ] Lancer `node supabase/tests/hcm.mjs` après `npm ci`. Les identités, Vault et cron y sont simulés.

## Dossier unique

Après sauvegarde, appliquer les deux scripts 18 et les deux scripts 19 avant le script 20-dossier-unique.sql, puis déployer l’interface correspondante en recette.

- Modifier le contact principal et vérifier que la pièce d’identité reste inchangée, puis tester dans l’autre sens.
- Vérifier les droits DRH, IT et salarié sur Demandes et approbations. Faire approuver un avenant par une autre DRH et vérifier sa disparition de la file.
- Contrôler les anciens rattachements avant et après rapprochement. Comparer les effectifs avec les affectations actives.
- Ouvrir une procédure de départ et vérifier le refus d’une sortie manuelle concurrente.

## Demandes et exécution des journaliers — script 32

- [ ] Vérifier la sauvegarde automatique et manuelle sur les six formulaires. Fermer puis rouvrir, changer de compte et vérifier l’isolation. Aucun passeport dans les brouillons.
- [ ] Vérifier les accès au compartiment privé depuis deux comptes. Tester cinq pièces, une sixième, un exécutable, un fichier de plus de 10 Mo, la suppression et le téléchargement après soumission.
- [ ] Configurer uniquement des adresses fictives ou contrôlées. Tester titulaire, remplaçant inactif, intérim, retrait d’accès et absence du titulaire.
- [ ] Tester les retours HOD et COO, les alertes, l’annulation motivée avant envoi, la génération automatique après accord et le téléchargement PDF. Vérifier le tarif et les deux dates incluses.
- [ ] Contrôler l’envoi au prestataire à la prise en charge, la reprise après erreur et l’absence de pièces RH dans le courriel.
- [ ] Tester les deux décisions sur une annulation après transmission. Vérifier le retour à l’état antérieur en cas de refus et le message au prestataire en cas d’accord.
- [ ] Vérifier une journée à zéro, une correction de présence, une journée manquante, le total réalisé et la clôture par un autre compte après confirmation du demandeur.

- [ ] Script 33 — vérifier que les anciens journaliers sont absents des listes et des liens directs, que leurs lignes sont conservées et que la validation des heures supplémentaires, des voyages et du circuit HOD puis COO fonctionne.

## Livraison 2026.12

Sur une base isolée, consigner le rôle, la référence fictive et le résultat de chaque contrôle.

- [ ] Le salarié ne voit que ses données et ne peut pas soumettre de demande de journaliers.
- [ ] Le superviseur et le manager soumettent une demande. Le HOD reçoit le lien. Le COO ne peut pas anticiper la validation.
- [ ] Chaque retour HOD ou COO conserve le commentaire, avertit le demandeur et relance le circuit complet après correction. Contrôler les destinataires à chaque étape.
- [ ] La DRH configure le prestataire et le point focal. Un autre salarié ne peut pas prendre la demande. Vérifier le PDF après validation, la transmission après prise en charge, la confirmation des présences et la clôture.
- [ ] Sur une seconde demande, vérifier l’annulation et son e-mail sans pièce jointe. Vérifier le traitement d’un échec et l’absence de doublon à la reprise.
- [ ] Contrôler un voyage à plusieurs bénéficiaires, le refus du manager, la correction, les droits du gestionnaire et la confidentialité des passeports.
- [ ] Vérifier les sauvegardes et le [retour arrière](livraison-2026-12.md) avant la fusion manuelle.

### Départs

- [ ] Vérifier la création par la DRH depuis Administration du personnel et depuis la fiche salarié. Exclure le compte concerné.
- [ ] Dans Demandes et approbations, vérifier la validation par une seconde DRH, puis la disparition de chaque quitus traité. Contrôler la réapparition après réouverture et l’absence de dossiers archivés.
- [ ] Vérifier les droits IT, paie, manager et le refus de la route /departs pour un salarié sans habilitation.
