# FabriRH · Feuille de route HCM

**22 décembre 2026 · Consolidation après fusion HCM et Demandes**

Sur `dev`, les fonctions HCM sont intégrées à la fiche salarié et aux rubriques métier. La recette du script 20 doit inclure le rapprochement des anciens postes, la vérification des effectifs et le contrôle des droits dans Demandes et approbations.

La priorité proposée est de valider le socle HCM et les départs en environnement isolé, puis de lancer le module 06, Congés et absences. Les échéances et les règles métier restent à valider par la DRH et l’IT.

## 1. Avant la mise en production

Les tests ciblés ont couvert les migrations sur PostgreSQL embarqué avec services Supabase simulés, les droits, le traitement transactionnel des imports et plusieurs scénarios de départ. Le déploiement et la recette sur Supabase restent à confirmer.

| Validation | Pilote proposé | Critère de réussite |
| --- | --- | --- |
| [ ] Application | IT | Tests complets, TypeScript, lint et build réussis. Parcours bureau et mobile vérifiés, libellés FR/EN relus. |
| [ ] Base et sécurité | IT | Sauvegarde restaurée sur une copie, scripts manquants appliqués dans l’ordre, types régénérés. Contrôles RLS, MFA, rôles cumulés, périmètres et stockage validés. |
| [ ] Comptes et alertes | IT | Script 17 vérifié. Invitation de test reçue, redirection et rattachement corrects. Distribution de `notification_outbox` contrôlée sans doublon. |
| [ ] HCM et import | RH et IT | Script 18 vérifié. Vault et masquage bancaire testés. Simulation sans écriture, confirmation DRH et rejet intégral des doublons. Rapprochement fiches, contrats, affectations et salaires. |
| [ ] Documents et rapports | RH et IT | OCR français et exclusion des pièces confidentielles vérifiés. Indicateurs rapprochés sur deux périodes. Rapport mensuel reçu sur SMTP de capture, sans doublon. |
| [ ] Départs | DRH, IT et paie | Script 19 et tâche planifiée validés sur comptes fictifs. Contrôler la date d’effet, les réembauches, les incidents, les quitus, le certificat et les durées de conservation. |

**Point de vigilance.** Le script 19 programme immédiatement la tâche de départ. Examiner les dates déjà échues avant son activation. Conserver un plan de reprise et faire signer la [recette](docs/recette.md) avant la mise en production.

Le [compte rendu de consolidation](docs/audit-consolidation.md) distingue les contrôles locaux des validations sur Supabase.

## 2. Périmètre des 36 modules

**Présent** indique que le parcours principal existe dans la branche. **Partiel** indique que seules certaines étapes sont disponibles. **Prévu** désigne un développement proposé. Ces statuts décrivent le code et ne garantissent pas une disponibilité en production.

| N° | Module | État | Couverture et prochaine étape |
| --- | --- | --- | --- |
| 01 | Personnel | Présent | Matricules, dossiers, contacts, personnes à charge, données sociales et bancaires, expatriation, versions et import Excel/CSV. Valider la reprise par lots de 500 nouveaux salariés maximum. |
| 02 | Organisation | Présent | Groupes, sociétés, centres de coûts, postes, vacances, effectifs, historique des responsables et simulations. Isoler les sociétés et encadrer les délégations effectives. |
| 03 | Contrats | Présent | Échéances, essais, renouvellements, Word, avenants, clauses, approbation, signature interne et impression PDF. Étudier la signature tierce et l’application des avenants au contrat source. |
| 04 | Documents | Présent | Stockage privé versionné, partage autorisé, pièces obligatoires, classement, index OCR et dates de revue. Valider le traitement des échéances. |
| 05 | Départs | Présent | Circuit détaillé ci-dessous. Valider le traitement planifié et les contrôles interservices. |
| 06 | Congés et absences | Prévu | Droits, soldes, demandes, justificatifs, validations, calendrier et export paie. |
| 07 | Pointage | Prévu | Import des pointeuses, anomalies, corrections tracées et clôture. |
| 08 | Plannings | Prévu | Rotations 2×8 et 3×8, nuits, repos et remplacements. |
| 09 | Heures supplémentaires | Partiel | Demande du manager et décision RH. Rapprocher les pointages, calculer et transmettre à la paie. |
| 10 | Rémunérations | Partiel | Historique lié aux contrats. Ajouter grilles, primes et campagnes de révision. |
| 11 | Paie | Prévu | Prioriser l’interface avec le logiciel de paie, les variables et les bulletins. Décider séparément du moteur de calcul. |
| 12 | Avantages sociaux | Prévu | Bénéficiaires, droits, prestations et suivi des coûts. |
| 13 | Avances et prêts | Prévu | Demandes, échéanciers, retenues et rapprochement. |
| 14 | Missions et frais | Partiel | Demande de voyage, devis des agences et décision. Reste à couvrir les justificatifs et remboursements. |
| 15 | Recrutement | Prévu | Besoins, candidatures, entretiens et embauche. |
| 16 | Intégration | Partiel | Création du dossier et du compte. Ajouter tâches par service et suivi de prise de poste. |
| 17 | Performance | Partiel | Appréciations confidentielles. Ajouter objectifs, campagnes et entretiens. |
| 18 | Formation | Prévu | Plan, budget, sessions, certifications et renouvellements. |
| 19 | Compétences et carrières | Prévu | Matrices de compétences, mobilité et développement individuel. |
| 20 | Succession | Prévu | Postes critiques, remplaçants et transferts de connaissances. |
| 21 | Planification des effectifs | Partiel | Effectifs cibles et réels par poste. Ajouter scénarios budgétaires et prévisions de recrutement. |
| 22 | Portail salarié | Partiel | Profil, coordonnées, attestations, documents et signatures. Ajouter congés, plannings et bulletins. |
| 23 | Portail manager | Partiel | Périmètre hiérarchique et quitus matériel. Créer une vue équipe avec file de validations. |
| 24 | Engagement | Prévu | Communications, enquêtes et reconnaissance. |
| 25 | Centre de services RH | Prévu | Tickets, attribution, délais et base de connaissances. |
| 26 | Pilotage | Présent | Tableaux de bord, exports, rapports personnalisés et comparaison de périodes. Automatiser les mesures encore saisies manuellement. |
| 27 | IA et prévisions | Prévu | Commencer par la recherche documentaire autorisée et des prévisions agrégées. |
| 28 | Sécurité et comptes | Présent | MFA, rôles, périmètres, audit, invitations individuelles et groupées, demandes RH vers IT. Renforcer la revue des habilitations. |
| 29 | Circuits de validation | Partiel | Circuits spécifiques et notifications en cloche. Mutualiser les règles, délégations, relances et envois. |
| 30 | API et intégrations | Partiel | API de lecture, clés par site et niveau, journal et Swagger. Ajouter connecteurs et écritures contrôlées. |
| 31 | Santé, sécurité et environnement | Prévu | Incidents, accidents et actions correctives. |
| 32 | Médecine du travail | Prévu | Visites et aptitudes avec cloisonnement des données médicales. |
| 33 | Équipements de protection | Prévu | Dotations, renouvellements et rapprochement avec les restitutions du module 05. |
| 34 | Discipline | Prévu | Procédures, échéances et pièces confidentielles. |
| 35 | Transport | Prévu | Lignes, arrêts, rotations et coûts. |
| 36 | Restauration | Prévu | Droits, consommations, subventions et facturation. |

## 3. Module 05 · Départs

- [x] Préparer une démission, un licenciement ou un départ à la retraite. Exiger une seconde approbation DRH et permettre une annulation motivée avant exécution.
- [x] Tracer l’entretien, la restitution informatique et les équipements. Recueillir les quitus IT, manager, paie et RH.
- [x] Enregistrer la référence et le montant net du décompte fourni par la paie.
- [x] Après le dernier jour travaillé à Dakar, enregistrer la sortie et retirer les rôles FabriRH. La tâche passe toutes les cinq minutes. Un quitus manquant bloque l’archivage sans retarder le retrait des rôles.
- [x] Produire un certificat imprimable, figer le dossier complet et calculer sa date de révision.
- [ ] Tester les sessions déjà ouvertes, le dernier administrateur, les réembauches et la reprise après incident sur Supabase isolé. Le formulaire historique de sortie reste distinct.
- [ ] Faire valider le certificat et les règles de conservation. Organiser la revue des archives à échéance.
- [ ] Étudier le rapprochement automatique avec la paie, l’inventaire et les services externes. Le calcul du solde et la fermeture des comptes tiers restent externes.

## 4. Ordre de développement proposé

| Étape | Modules | Résultat attendu |
| --- | --- | --- |
| 1. Congés et validations | 06, 22, 23, 29 | Un salarié dépose une demande. Son manager et la RH la traitent dans leur périmètre. Le solde, le calendrier et l’historique restent cohérents en cas de refus ou d’annulation. |
| 2. Temps de travail | 07–09, 30 | Une rotation pilote est rapprochée des pointages et des heures supplémentaires avant clôture. |
| 3. Paie et coûts | 10–14, 21, 26 | La paie valide un export mensuel et explique les écarts entre budget et réalisé. |
| 4. Talents et services RH | 15–20, 24–25 | Relier recrutement, intégration, objectifs et formation au dossier salarié. |
| 5. Activités industrielles | 31–36 | Tester d’abord la sécurité, les habilitations et les équipements sur un site pilote. |
| 6. Analyse avancée | 27 | Valider la qualité, les autorisations et la traçabilité des données avant toute expérimentation. |

Les améliorations des modules 01 à 05 et 28 se poursuivent à chaque étape.

**Références** · [Guide d’utilisation](docs/guide-utilisation.md) · [Périmètre HCM et indicateurs](docs/hcm.md) · [Scripts SQL](docs/sql-manuel/README.md) · [Recette](docs/recette.md)
