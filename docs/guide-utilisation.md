# Fabri RH — Guide d'utilisation

Fabri RH centralise la gestion du personnel de Fabrimétal Sénégal. Ce guide en français est disponible dans le menu **Guide d'utilisation** et peut être imprimé. Les fonctions visibles varient selon vos rôles et périmètres ; demandez les accès nécessaires à l'administrateur IT.

## 1. Connexion, langue et menu du compte

1. Ouvrez l'application et saisissez votre e-mail et votre mot de passe. Un nouveau compte reçoit une invitation pour choisir son mot de passe ; l'inscription publique est désactivée.
2. Si votre rôle exige la double authentification (DRH, gestionnaire RH, paie, administrateur IT), validez le code à six chiffres de votre application d'authentification. Lors du premier accès, suivez les étapes d'enrôlement et scannez le QR code.
3. Si vous avez oublié votre mot de passe, utilisez **Mot de passe oublié** puis le lien reçu sur votre adresse de connexion.
4. Le sélecteur **FR / EN** est disponible à la connexion et dans l'en-tête. Le français est la langue par défaut ; le choix est mémorisé sur cet appareil. Certains écrans et documents métier restent en français.

### Mon compte

Dans l'en-tête, juste à droite de la **cloche de notifications**, cliquez sur l'avatar qui affiche vos initiales. Le menu déroulant contient votre nom (s'il est renseigné), votre e-mail, votre rôle affiché et l'action **Se déconnecter**. Il n'y a plus de bloc compte en bas du menu latéral.

Cette présentation fonctionne sur ordinateur et téléphone. Sur mobile, le bouton à trois lignes, à droite de l'avatar, ouvre la navigation. Au clavier, Tab permet d'atteindre l'avatar, Entrée d'ouvrir le menu, les flèches de naviguer et Échap de le fermer.

Une période d'inactivité entraîne la déconnexion automatique (30 minutes par défaut, réglable dans Paramètres RH). La déconnexion volontaire ferme la session et efface les brouillons et données RH du cache local. Ne laissez pas votre session ouverte sur un appareil partagé.

## 2. Accueil et droits d'accès

**Demandes et approbations** regroupe les accès aux demandes de coordonnées, d’attestation et de compte, aux contrats à valider et aux seules validations et quitus de départ en attente de votre intervention. Chaque circuit conserve ses propres habilitations.

L'accueil présente les informations et raccourcis disponibles selon votre rôle. Les accès peuvent être limités à un site, une unité, une équipe ou à vos seules données. Un même compte peut cumuler plusieurs rôles ; le rôle affiché dans le menu du compte n'énumère pas toutes vos permissions.

| Profil | Usage courant (matrice de droits par défaut) |
| --- | --- |
| Employé | Mon profil, données propres, coordonnées et attestations |
| Gestionnaire RH / DRH | Personnel, contrats, documents et demandes RH selon les permissions attribuées |
| Manager | Consultation et suivi dans le périmètre autorisé |
| Paie | Données nécessaires à la rémunération selon les permissions |
| Direction / auditeur | Consultation et contrôle selon les permissions |
| Administrateur IT | Comptes, rôles, invitations, demandes d'accès, API et documentation technique ; pas d'accès RH global par défaut |

La matrice réelle dans **Permissions** prime sur ce tableau indicatif. Ne tentez pas de contourner un accès refusé.

## 3. Employés et organisation

- **Liste des employés** : recherchez par nom ou matricule, filtrez par statut, site ou unité et exportez les données autorisées.
- **Nouvel employé** : renseignez les champs obligatoires. Le matricule est généré automatiquement sur quatre chiffres (`0001` à `9999`), unique et permanent. Les anciens matricules provisoires `PROV-…` peuvent être remplacés une seule fois.
- **Identité** : état civil, genre, nationalité (Sénégal proposé par défaut), e-mail personnel et professionnel, téléphone, autres coordonnées. Vérifiez l'adresse professionnelle avant de demander un compte. Le genre « Homme » est proposé à la création : corrigez-le si nécessaire.
- **Poste** : affectations, unité, poste et sites ; lors d'une nouvelle affectation, la précédente est fermée à la veille de la nouvelle date de début.
- **Organigramme** : explorer les directions, départements, services et équipes. Les référentiels (postes, catégories, sites, motifs de sortie) sont gérés par les personnes autorisées.
- **Archivage** : il remplace la suppression ; la fiche et les actions restent traçables. Les onglets sont visibles selon les droits : Identité, Famille et contacts, Administration, Poste, Contrats et sortie, Rémunération, Documents, Performance, Historique.

## 4. Contrats, périodes d'essai et sorties

- Dans la fiche, ouvrez **Contrats et sortie** puis créez le nouveau contrat : CDI, CDD, stage ou consultant. Pour les durées déterminées, saisissez le début et la durée en mois ; la fin prévue est calculée (début + durée − 1 jour).
- Le plafond paramétré pour un CDD (24 mois par défaut) et l'interdiction de chevauchement sont contrôlés par la base.
- **Renouveler** crée le contrat suivant, lié au précédent. **Convertir en CDI** clôt le CDD et ouvre un CDI.
- Les écrans **Fins de contrat**, **Retraites** et **À régulariser** permettent de suivre les échéances, départs et CDD échus encore en poste. Ajustez les filtres site/unité selon vos droits.

### Période d'essai

À la création d'un contrat, choisissez aucune, 1 mois ou 2 mois. L'essai est renouvelable une fois, pour la même durée, par **Renouveler l'essai** dans l'onglet Contrats. Le suivi des essais existe à l'adresse `/contrats/essai` (menu Périodes d’essai selon vos droits). Il présente la fin d'essai et le temps restant. Les alertes sont gérées par le paramètre `notice_days_probation` (15 jours par défaut).

### Sorties et réembauches

Pour une démission, un licenciement ou une retraite, suivez la procédure de la section 14. Pour tout autre cas sans procédure en cours, choisissez **Autre motif de sortie** et renseignez la date et le motif. Le contrat et l'affectation en cours sont clos à la date de sortie. Certains motifs sont confidentiels. Une réembauche est enregistrée en créant un nouveau contrat ; l'employé redevient actif selon les règles de la base et son ancienneté actuelle repart de la nouvelle entrée.

### Contrat de travail Word

Renseignez l'identité, le poste, le contrat, la période d'essai et la rémunération (base, sursalaire, transport, autres avantages, catégorie conventionnelle). Dans **Contrats et sortie**, utilisez le bouton **Contrat** pour afficher le modèle puis **Télécharger (.docx)**. Les champs manquants sont laissés en pointillés et signalés ; complétez-les et régénérez.

Le modèle adapte le titre, la qualité, la durée et la rupture au type de contrat, ainsi que les accords au genre indiqué. Le salaire brut regroupe base et sursalaire ; vérifiez les montants et les formulations avant signature. Les adaptations contractuelles doivent être validées par les responsables compétents. Le modèle source se trouve dans `scripts/MODELE_CDD_HOMME_SEBIKHOTANE.docx` ; le script `scripts/build-contract-template.py` régénère le modèle balisé. Chaque génération est tracée.

## 5. Rémunération, documents et appréciations

- **Rémunération** : historisez les lignes de rémunération autorisées ; chaque ligne peut être rattachée à un contrat du même employé. Les données sont affichées uniquement avec la permission correspondante.
- **Documents** : choisissez le type ; les formats PDF, JPG, PNG jusqu'à 10 Mo sont acceptés. Une description facultative (500 caractères) est possible ; évitez d’y saisir des données sensibles inutiles. Une nouvelle version conserve l'historique. Le fichier est privé ; ouvrir un document génère un lien signé de 60 secondes environ et inscrit l'accès au journal. Ne transmettez pas ce lien.
- **Documents confidentiels** : seuls les rôles autorisés peuvent les consulter. Les documents arrivant à expiration donnent lieu à des alertes selon la configuration.
- **Appréciations** : nature (contrat, performance, autre), date, note facultative de 1 à 5, titre et commentaire. Selon la matrice par défaut, la DRH crée/modifie/archive, les gestionnaires RH créent/modifient, les managers et la direction consultent dans leur périmètre ; paie et IT n'y ont pas accès. Un salarié ne voit jamais ses propres appréciations. Les commentaires ne figurent pas dans l'historique.

## 6. Tableau de bord et exports

Le tableau de bord présente l'effectif en poste, les âges et anciennetés, les répartitions (genre, contrats, unités, sites…), les entrées et sorties. Les données salariales dépendent de la permission de rémunération. Les filtres et périmètres s'appliquent aux chiffres. Chaque graphique dispose de ses données et de possibilités d'export selon l'écran.

Les boutons CSV/Excel existent notamment sur la liste des employés, les suivis de contrats concernés, les utilisateurs, le journal d'audit, les accès aux documents et les tableaux de bord. Les exports suivent les droits et les filtres de l'écran ; les journaux exportent la page affichée. Conservez les fichiers sur un emplacement RH autorisé.

## 7. Libre-service : Mon profil

Un compte lié à une fiche voit **Mon profil**. L'employé peut consulter les onglets d'identité, poste, contrats, rémunération et documents dans les limites accordées ; jamais les dossiers des autres employés.

### Modifier ses coordonnées

1. Ouvrez **Mon profil → Mes coordonnées**.
2. Saisissez les corrections (téléphone, adresse, situation familiale, enfants à charge), puis envoyez pour validation. Une seule demande en attente à la fois ; elle peut être annulée avant traitement.
3. La DRH ou le gestionnaire autorisé ouvre **Demandes de coordonnées**, compare les informations, accepte (mise à jour de la fiche) ou refuse avec une note.

### Demander une attestation de travail ou de congé

1. Ouvrez **Mon profil → Mes attestations**. L'onglet est accessible directement depuis le profil ; le lien peut aussi utiliser `/mon-profil?onglet=attestations`.
2. Choisissez Attestation de travail ou Attestation de congé. Pour le congé, renseignez les dates souhaitées si utiles et une précision facultative, puis envoyez la demande. Une demande en attente par type est autorisée.
3. Vous pouvez annuler votre demande en attente après confirmation. Le statut (en attente, délivrée, refusée ou annulée) et la réponse RH sont visibles dans la liste.
4. La RH reçoit une notification et traite la demande depuis **Demandes d'attestation** : délivrer avec un message (par exemple, lieu de retrait) ou refuser. Le document est préparé par les RH ; le suivi n'est pas une génération automatique de l'attestation.

Les notifications d'attestation utilisent le type de demande et la décision pour afficher le message dans la langue active. La réception d'un e-mail dépend du dispositif d'envoi configuré.

## 8. Donner un accès à un employé

### DRH ou gestionnaire RH — demander un accès

1. Vérifiez la fiche : l'employé est en poste, n'a pas de compte et dispose d'une adresse e-mail individuelle valable, professionnelle de préférence.
2. Cliquez sur **Demander l'accès**. Le statut « Demande d'accès en attente » apparaît ; si nécessaire, **Annuler** retire la demande tant qu'elle n'est pas traitée.
3. L'administrateur IT reçoit une notification. Une seule demande en attente est acceptée par dossier.

### Administrateur IT — traiter une demande

1. Ouvrez **Demandes et approbations → Demandes d'accès**. Les demandes visibles sont enrichies côté serveur avec le nom, le matricule et l'adresse d'invitation : vous n'avez pas besoin d'un accès global aux dossiers RH.
2. Vérifiez le destinataire ; l'adresse professionnelle valide est prioritaire, sinon l'adresse personnelle valide est utilisée. Une adresse absente/invalide ou une fiche introuvable est indiquée explicitement ; demandez une correction à la RH.
3. Ajoutez une note (facultative), puis **Accepter et inviter** ou **Refuser**. La demande ne doit devenir acceptée qu'après la création ou le rattachement vérifié du compte. L'historique des demandes traitées reste visible.

Si vos droits le permettent également sur la fiche, utilisez **Donner l'accès** pour une invitation individuelle sans demande préalable.

### Administrateur IT — invitations groupées

1. Ouvrez **Utilisateurs → Inviter les employés**. La préparation est une simulation, sans création de compte ni envoi d'e-mail.
2. Contrôlez les nombres : employés en poste éligibles (sans compte, adresse valide), comptes déjà associés et fiches sans adresse valide. L'application propose l'adresse professionnelle valide, avec repli sur la personnelle valide.
3. Vérifiez que les adresses sont réellement joignables avant d'envoyer. Un domaine de démonstration se terminant par `.test` n'est pas une adresse réelle de réception.
4. Cliquez sur le bouton **Envoyer … invitation(s)** après validation. Le résultat indique les invitations effectuées, les rattachements d'un compte existant et les échecs éventuels. Si une limite d'envoi est atteinte, vérifiez les résultats avant de relancer le lot ; les comptes déjà associés sont exclus lors d'une nouvelle préparation.

En cas d'erreur de préparation, l'envoi est désactivé : lisez le message, cliquez sur **Réessayer** et contactez l'IT si nécessaire. N'invitez jamais un lot de données de test sur de vraies adresses.

### Rattachement compte–dossier et connexion

À la création d'un compte, la base recherche un dossier non archivé et libre ayant l'adresse professionnelle correspondante, puis l'adresse personnelle si aucune correspondance professionnelle n'existe. La correspondance doit être unique ; sinon un dossier avec un nouveau matricule peut être créé à compléter. Le rôle Employé est attribué lorsqu'un dossier est associé. Ne réattribuez pas un compte lié à une autre personne : faire vérifier les doublons d'adresse par les RH.

Après avoir reçu l'invitation Supabase Auth, l'utilisateur suit le lien pour définir son mot de passe, se connecte et termine le MFA si son rôle l'exige. Une invitation acceptée par le serveur ne prouve pas la réception du message ; vérifier l'adresse, les indésirables et la configuration e-mail.

## 9. Administration et notifications

- **Utilisateurs** : invitation, attribution de plusieurs rôles et périmètres (sites/unités), désactivation/réactivation, réinitialisation mot de passe ou MFA. Les actions de gestion sont réservées aux droits `users:create` / `users:edit`; la DRH et le gestionnaire RH consultent selon la matrice.
- **Permissions** : matrice rôle × permission × portée ; l'administrateur IT gère les droits, avec un garde-fou contre la perte de l'administration. Ne pas élargir temporairement les accès RH pour résoudre une invitation.
- **Paramètres RH** : âge de retraite, plafonds, délais de notification/essai, inactivité, clés API, notifications e-mail et configuration des destinataires d'alertes (onglet Alertes selon les droits).
- **Journal d'audit** : qui a fait quoi, quand, avec les valeurs autorisées avant/après. **Accès aux documents** retrace les ouvertures. Les journaux ne se modifient pas depuis l'application.
- **Cloche** : ce bouton situé en haut à droite affiche les alertes et demandes. Le compteur indique le nombre de notifications non lues. Cliquez sur une notification de demande RH, même déjà lue, pour ouvrir directement la demande. Cliquez sur « Toutes les demandes » pour revenir à la liste. Les alertes planifiées sont générées par la base selon les règles, les délais et les destinataires.

L'interrupteur de notifications e-mail contrôle la mise en file des alertes concernées. La distribution des messages en file nécessite un service de distribution opérationnel ; les invitations et mots de passe utilisent distinctement Supabase Auth. En cas d'incident, contacter IT.

## 10. Préparer un import de données

Le bouton **Importer** sur la page Employés est réservé aux droits d'import (DRH/gestionnaire RH par défaut). Il permet de télécharger un modèle Excel/CSV (avec colonnes attendues), de sélectionner un fichier, de vérifier sa structure et de lancer une simulation. Les valeurs ou référentiels non reconnus et les anomalies sont signalés ; exportez le rapport disponible, corrigez le fichier ou les référentiels, puis recommencez.

La simulation reprend la durée maximale configurée par les RH et signale les écarts entre catégorie et statut. Les matricules numériques courts sont complétés sur quatre chiffres. Vérifiez le nom et les prénoms de la première ligne de chaque salarié. Des identités divergentes pour un même matricule bloquent la création.

**La simulation ne crée aucune fiche.** Après correction des alertes, la DRH peut sélectionner **Créer les dossiers** puis confirmer le nombre de salariés. La reprise crée uniquement de nouveaux dossiers, par lots de 500 au maximum. Un matricule existant annule le lot. Rapprochez les effectifs, les contrats et les rémunérations après chaque import.

## 11. API et documentation technique (administrateur IT)

Menu **API et clés** : attribuez une clé par application (paie, pointage…), avec le niveau minimal : identité, contrats, coordonnées, rémunération. La durée de vie est obligatoire, 365 jours au plus par défaut. La clé n'est affichée qu'une fois ; transmettre par un canal sécurisé. Révoquer une clé perdue, expirée ou compromise et créer une nouvelle clé. Les appels de clés reconnues sont journalisés.

Le menu **Documentation API** donne accès à Swagger ; les intégrations de lecture sont décrites dans `docs/api.md`. Le menu **Documentation** regroupe le guide technique et les références du projet. Les clés API ne sont pas des identifiants de connexion à l'application.

## 12. Aide et incidents

- Si une page ne se charge pas, vérifiez le réseau, réessayez et relevez le message (sans copier de données RH ou de secrets dans un canal non autorisé).
- Si un bouton ou une page est absent, vérifiez vos permissions, votre périmètre et la validation MFA. Contactez l'administrateur IT.
- Pour une invitation : distinguer erreur de préparation, absence d'adresse valide, compte déjà associé, échec de rattachement et e-mail non reçu. Ne pas modifier arbitrairement les droits RH ou recréer plusieurs comptes.
- Pour une demande RH : vérifier le statut et l'historique avant de la soumettre à nouveau.
- En cas de signalement, indiquer la page, la date, l'heure et le message d'erreur. Les tests de recette sont détaillés dans `docs/recette.md`.

## 13. Dossier salarié et pilotage

Dans **Personnel → fiche salarié → Poste → Responsable hiérarchique**, cliquez sur **Modifier** pour changer le supérieur direct. Le champ est aussi disponible lors de la création du salarié.

Ouvrez la fiche salarié. Utilisez **Famille et contacts** pour les urgences et les personnes à charge, **Administration** pour la pièce d’identité, la protection sociale et l’expatriation, **Rémunération** pour la banque et **Documents** pour les pièces partagées. Retrouvez les clauses et règles dans **Paramètres**, les comparaisons dans **Pilotage et rapports**. Les modifications sont versionnées. Dans **Organisation et organigramme**, créez le groupe, la société, le centre de coûts et la fiche de poste avant d’affecter les salariés. Dans **Contrats et sortie**, un deuxième responsable doit approuver le texte soumis.

Dans **Mon profil → Documents → Documents partagés et signatures**, relisez le texte approuvé avant de confirmer votre signature interne. Consultez les pièces partagées dans Documents selon vos habilitations.

Le [guide HCM](hcm.md) décrit les parcours, les simulations, les règles documentaires, le calcul des indicateurs et les limites actuelles.


## 14. Gestion des départs

Ouvrir **Administration du personnel → Gestion des départs** pour préparer un départ, suivre les quitus, imprimer le certificat et archiver le dossier. La création reste disponible depuis **Fiche salarié → Contrats et sortie**. Dans **Demandes et approbations**, seuls les dossiers nécessitant votre intervention apparaissent. Le module concerne les nouvelles procédures. Les sorties historiques restent visibles dans la fiche. Ne pas saisir une deuxième sortie manuelle pour un dossier planifié.

1. La DRH choisit un salarié, le motif, les dates, l’employeur et les fonctions exercées avec leurs périodes. Vérifier la date d’embauche pour le certificat. Renseigner les références de notification et de préavis ainsi que la durée de conservation validée pour ce dossier. Pour la retraite, documenter aussi la vérification des droits, la référence de pension et la transmission. Les démarches auprès des organismes restent à effectuer hors FabriRH.
2. Une autre personne habilitée DRH contrôle puis valide. Le salarié concerné ne peut pas intervenir sur son propre départ. Une annulation motivée reste possible tant que la sortie n’a pas été exécutée. Corriger une erreur en annulant puis en recréant la demande.
3. Après validation, chaque intervenant ouvre son volet, consigne les références et réserve éventuelle, puis coche la validation quand son contrôle est terminé. La dernière décision de chaque volet fait foi. Une nouvelle décision peut rouvrir le contrôle avant archivage.
   - DRH — entretien de départ ou dispense motivée, puis quitus RH et remise des pièces.
   - IT — restitution des matériels avec numéros d’inventaire et vérification des accès externes.
   - Manager de la chaîne hiérarchique — retour de l’outillage, des badges et des équipements.
   - Paie — reporter le montant net en FCFA du solde de tout compte et la référence du décompte validé. Le calcul et le virement restent dans le système de paie. Seuls les intervenants habilités aux rémunérations voient le montant.
4. Après le dernier jour travaillé, à l’heure de Dakar, la tâche passe toutes les cinq minutes. Elle enregistre la sortie, applique les règles de clôture des contrats et affectations et archive les rôles FabriRH du compte rattaché. Un dossier déjà échu passe au prochain traitement. Les quitus en attente ne le retardent pas. Une erreur apparaît dans le filtre **Traitement bloqué**. Prévenir IT immédiatement. L’ancien formulaire de sortie ne déclenche pas ce circuit.
5. Le compte Supabase Auth, les sessions du fournisseur d’identité et les comptes externes ne sont pas supprimés. Vérifier séparément la messagerie, le VPN et les applications tierces. Pour une réembauche, IT réattribue les seuls droits nécessaires après vérification du nouveau contrat.
6. Après sortie, la DRH ouvre **Imprimer / PDF**, contrôle le projet de certificat, l’enregistre via le navigateur et le fait signer. Le motif, les notes et les montants sont exclus du certificat.
7. Lorsque les cinq contrôles sont validés, archiver le dossier. L’historique est figé dans le module. La date de révision est calculée à partir de l’archivage. RH doit valider les règles de conservation et organiser la revue à échéance. Aucune purge automatique ni certification de conformité juridique n’est fournie.

## 15. Demandes de journaliers

Les onglets **Voyage**, **Journaliers** et **Heures supp.** apparaissent selon vos droits. Vous pouvez changer d’onglet sans perdre votre saisie tant que la page reste ouverte. Pour reprendre un voyage plus tard, enregistrez le brouillon puis ressaisissez les numéros de passeport à la reprise.

Dans **Demandes et approbations → Nouvelle demande**, un superviseur ou un manager choisit **Journaliers**. Le compte connecté et la date sont enregistrés automatiquement. Sélectionnez le département parmi les départements actifs. Indiquez le poste, la quantité, les dates de début et de fin et le shift du matin ou du soir.

Les listes HOD et COO affichent les responsables hiérarchiques en poste désignés sur au moins une fiche active, avec leur matricule et leur unité si elle est renseignée. Choisissez deux personnes distinctes du demandeur et l’une de l’autre. Tous les noms sont sélectionnables. Si le compte d’un responsable est absent ou inactif, la soumission reste bloquée. Faites vérifier le rattachement par l’administrateur IT ou choisissez un autre responsable habilité. La date de fin peut être identique à la date de début ou postérieure. Pour valider, le responsable doit rester en poste et encadrer au moins un salarié actif.

Les responsables utilisent **À traiter**. Le HOD valide en premier et le COO en dernier. Pour retourner le dossier, indiquez un motif. Le demandeur retrouve la demande dans **Mes demandes**, la corrige et la renvoie au HOD, même après un retour du COO. Ouvrez **Historique** pour comparer les soumissions et lire les commentaires.

Le demandeur reçoit une notification dans la cloche à chaque soumission, validation ou retour. Le HOD est prévenu à chaque soumission. Le COO est prévenu après validation du HOD. Cliquez sur une alerte pour ouvrir le dossier et consulter les commentaires dans son historique. Les alertes des autres utilisateurs sont actualisées toutes les minutes lorsque la page est active.

## 16. Consultation bancaire

Dans **Personnel → fiche salarié → Rémunération → Coordonnées bancaires sécurisées**, seuls les quatre derniers caractères du numéro sont visibles par défaut. Pour afficher le numéro complet, ouvrir une session avec double authentification puis choisir **Afficher sous MFA**. Cette action est journalisée. Elle nécessite le rôle DRH et les droits globaux de consultation et modification du personnel ainsi que de consultation des rémunérations. Le chiffrement nécessite la clé hcm_bank_key dans Vault.

## 17. Unités du compte utilisateur

La sélection est facultative. Elle indique le périmètre des permissions configurées avec la portée « unité ». Par exemple, sélectionner Production couvre aussi les services rattachés à Production pour ces permissions. Les droits globaux restent globaux. Le rôle Manager standard suit les liens hiérarchiques. L’affectation professionnelle se règle dans la fiche salarié, onglet Poste.

## 18. Heures supplémentaires

Après le script 34, la DRH renseigne dans Paramètres les shifts, les dates fériées et la durée de référence du forfait en minutes. Vérifier les dates chaque année. Un jour férié absent de la liste suit le régime ordinaire de son jour de semaine.

1. Dans **Demandes et approbations → Nouvelle demande → Heures supp.**, le responsable ayant des collaborateurs directs choisit le département concerné, même différent du sien. Sélectionner le HOD, éventuellement le COO en qualité de HOD. La date de demande est automatique.
2. Indiquer la période inclusive, le motif et éventuellement le shift. Ajouter les salariés actifs du département et préciser pour chacun les horaires prévus, répétés chaque jour. Une fin antérieure au début indique un passage à minuit.
3. Le HOD approuve et les RH et la Paie sont averties ensemble dans la cloche. Imprimer l’autorisation en PDF depuis le navigateur. Un retour motivé permet au demandeur de corriger et de repasser par le HOD ou d’annuler. Les décisions restent dans l’historique.
4. Après exécution, la Paie importe uniquement les heures supplémentaires réalisées, en CSV ou première feuille XLSX. Fournir une ligne par matricule et date de début de vacation. Conserver les zéros du matricule. Pour une absence, saisir ABS dans les deux colonnes horaires.

```csv
Matricule;Date;Début;Fin
0174;2027-01-09;08:00;12:00
0175;2027-01-09;ABS;ABS
```

5. Les RH contrôlent le relevé. La Paie choisit pour chaque bénéficiaire concerné un forfait de 7 500, 10 000 ou 15 000 FCFA pour les samedis et dimanches. Le calcul par tranche est arrondi au franc le plus proche, sans plafond (forfait × minutes réalisées ÷ minutes de référence). Les vacations sont séparées à minuit, heure de Dakar. Les jours fériés priment sur le week-end.
6. Pour les jours de semaine et les jours fériés, la Paie calcule et saisit manuellement les montants applicables. Contrôler le relevé avant clôture. Les montants sont réservés à la Paie. Le relevé peut être imprimé en PDF ou exporté en Excel.

## 19. Demandes de voyage

Dans **Demandes et approbations → Équipe voyages et agences**, la DRH sélectionne un compte actif lié à une fiche salarié, choisit **Titulaire** et clique sur **Appliquer**. Les gestionnaires partagent les voyages approuvés. Par défaut, trois titulaires et deux remplaçants sont possibles. **Réserve** ne donne aucun accès de gestion. Choisir **Intérim actif** pour ouvrir cet accès, puis **Réserve** pour le suspendre ou **Retirer** pour enlever l’affectation.

Dans **Voyage**, saisir au moins deux caractères du nom ou du prénom, ou le matricule complet. Sélectionner le nom proposé avec la souris ou les flèches puis Entrée. Pour un voyageur externe, saisir librement le nom. Renseigner séparément le passeport de chaque bénéficiaire. Utiliser **Ajouter un bénéficiaire** pour les personnes qui partagent le même trajet et les mêmes dates. Après validation, les gestionnaires actifs peuvent consulter les numéros jusqu’à l’émission, sauf sur leur propre demande. La consultation est enregistrée.

Le supérieur doit motiver tout retour. Dans **À corriger ou annuler**, le demandeur peut modifier la demande et la renvoyer au supérieur actuel avec la même référence et le même historique. Laisser le numéro vide conserve celui d’un bénéficiaire inchangé déjà enregistré. Une annulation est définitive et supprime les numéros.

### Type de voyage

**Aller simple** est sélectionné par défaut. Choisir **Aller-retour** pour afficher la date de retour obligatoire. Le retour peut avoir lieu le jour du départ ou plus tard. Repasser à **Aller simple** retire la date de retour de la demande. Pour les anciennes demandes, une date de retour indique un aller-retour.

### Choisir les villes du voyage

Ouvrir **Départ de** ou **Arrivée** pour parcourir les villes par pays. Taper un pays, une ville avec ou sans accents ou un code IATA comme **DSS**. Cliquer sur la ville ou utiliser les flèches et Entrée. Le formulaire enregistre la ville et le pays. Les codes servent à la recherche. Si un aéroport précis est requis, le préciser dans les commentaires. La saisie libre reste possible pour une localité absente.

## 20. Brouillons et pièces jointes

Les nouvelles demandes de journaliers, voyages, heures supplémentaires, attestations, coordonnées et accès disposent d’un brouillon privé par type et par compte. Les demandes d’accès sont séparées par salarié. Attendre la mention **Brouillon enregistré** ou cliquer sur **Enregistrer le brouillon** avant de quitter. Éviter de modifier le même brouillon dans plusieurs onglets. Reprendre le brouillon depuis le formulaire. Ressaisir les numéros de passeport avant soumission.

Dans **Pièces jointes**, ajouter jusqu’à cinq fichiers de 10 Mo chacun au format PDF, Word, Excel, JPG ou PNG. Retirer un fichier erroné avant soumission. Le prestataire reçoit seulement le bon de travail. Les pièces restent privées. L’annulation d’un voyage dans FabriRH ne résilie pas une réservation externe.

## 21. Exécution des demandes de journaliers

La DRH définit un titulaire et des remplaçants dans **Point focal et prestataire**. Pour déléguer, sélectionner un remplaçant en intérim actif. Effacer l’intérim pour revenir au titulaire. Si le titulaire est le demandeur, activer un autre point focal. Indiquer le prestataire unique, son courriel et le tarif en FCFA par personne et par jour.

Après accord du COO, le bon est préparé automatiquement. Le tarif et le prestataire sont figés lors de sa création. Le montant prévisionnel couvre tous les jours calendaires, dates incluses. Le point focal vérifie le PDF et clique sur **Prendre en charge et envoyer le bon**. La DRH conserve la visibilité sur l’exécution.

Le demandeur peut annuler avec motif avant transmission. Après envoi et jusqu’à la clôture, le point focal accepte ou refuse la demande d’annulation en expliquant sa décision. Un accord déclenche un courriel d’annulation. Un refus rétablit l’étape précédente.

Le demandeur ou le point focal indique chaque jour le nombre de présents, y compris zéro. Une nouvelle saisie pour la même date corrige le pointage et laisse une trace. Le montant réalisé correspond au total des présences multiplié par le tarif. Après le dernier pointage, le demandeur confirme le service fait. Le point focal clôture ensuite la demande. Le dossier reste consultable dans l’historique.

Le script 33 retire les anciens dossiers de journaliers du circuit RH. Utiliser uniquement **Demandes de journaliers** pour les demandes passant par le HOD et le COO.

En cas d’échec de transmission d’un bon, la DRH vérifie avec le prestataire si le bon a été reçu avant de relancer son envoi. La mention « transmis » confirme la prise en charge par le service de messagerie.
