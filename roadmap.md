# Roadmap — Fabri RH

État fonctionnel du code, non calendrier de livraison. Les éléments cochés existent dans le dépôt ; leur disponibilité en production dépend de la fusion, du déploiement, des migrations et de la recette.

Sur `dev`, les fonctions HCM sont intégrées à la fiche salarié et aux rubriques métier. La recette du script 20 doit inclure le rapprochement des anciens postes, la vérification des effectifs et le contrôle des droits dans Demandes et approbations.

La priorité proposée est de valider le socle HCM et les départs en environnement isolé, puis de lancer le module 06, Congés et absences. Les échéances et les règles métier restent à valider par la DRH et l’IT.

- [x] Socle : authentification, MFA selon le rôle, RLS, rôles/périmètres, audit, session et déconnexion.
- [x] Personnel : fiches, matricule automatique, e-mail professionnel, nationalité, affectations, organigramme, exports, appréciations confidentielles et documents privés/versionnés.
- [x] Contrats : renouvellement, CDI, sorties, échéances, retraites, période d'essai, génération de contrat Word et rémunération rattachée au contrat.
- [x] Libre-service : Mon profil, demandes de coordonnées, demandes d'attestations avec traitement RH et notifications.
- [x] Comptes : demande RH de compte, traitement IT, invitation individuelle ou groupée, simulation et lien compte–fiche ; correctif de lecture serveur (script SQL 17).
- [x] Tableau de bord RH, alertes en cloche, planification des alertes quotidiennes et file d'attente e-mail.
- [x] API de lecture, clés par niveau/site, journal des appels et Swagger.
- [x] Interface FR/EN, menu du compte dans l'en-tête et adaptation mobile.
- [x] Import : modèle Excel/CSV et simulation avec rapport d'anomalies ; pas d'écriture automatique.

- [x] HCM initial : fiches complémentaires, structure multi-entreprises, simulations, validation et signature interne, classement documentaire, indicateurs et import transactionnel. Voir [le périmètre](docs/hcm.md).

## À valider ou compléter

| Sujet | Travail restant | Critère de sortie |
| --- | --- | --- |
| HCM | Recette Vault, OCR français, SMTP de capture, ergonomie mobile et droits par rôle | Validation RH et IT |
| Évolutions HCM | Isolation des entités, délégations exécutoires, signature tierce et automatisation des sources de coûts | Spécifications métier à valider |
| Déploiement | Synchroniser code/base et appliquer les scripts manquants | Build déployé et checklist de recette signée |
| Invitations réelles | Vérifier SMTP, redirections, réception et première connexion sur adresses de test réelles | Compte employé lié à la bonne fiche, accès à ses seules données |
| Alertes par e-mail | Configurer/valider le consommateur de `notification_outbox` et le suivi des échecs | Envoi confirmé sur environnement de recette, sans doublon |
| Import définitif | Valider la création transactionnelle DRH sur une copie isolée | Recette d'import et rapprochement des effectifs validés |
| Internationalisation | Traduire les écrans et documents métier qui restent en français | Relecture FR/EN et test des libellés/statuts |
| Qualité et sécurité | Mesurer en conditions réelles, contrôler les rôles, tester restauration et stockage | Recette de sécurité/performance et plan de reprise validés |

Les choix de priorité et les échéances restent à valider par les responsables RH/IT.


## Module 05 · Départs

- [x] Dossiers de démission, licenciement et retraite, seconde approbation, entretien, quitus, montant issu de la paie, retrait planifié des rôles, certificat imprimable et date de revue.
- [ ] Recette Supabase isolée avec pg_cron, revue du modèle de certificat, durées de conservation et contrôles RH/IT.
- [ ] Intégrations externes éventuelles pour le calcul de paie, les actifs informatiques et les comptes tiers.

## Demandes — exécution des journaliers sur dev

- Intégré au code avec le script 32 : brouillons privés, pièces jointes, annulations, point focal et intérim, prestataire unique, bon PDF avec montants en FCFA, transmission par e-mail, suivi des présences, service fait et clôture.
- Avant mise en service : appliquer les migrations en recette, paramétrer le prestataire et son tarif, installer le traitement privé des bons puis valider Stockage et messagerie sur un environnement isolé. Voir [la recette](docs/recette.md) et [les consignes techniques](docs/demandes.md#bons-de-travail).

- Sur feature/prochains-modules, script 34 — heures supplémentaires avec pointage et forfaits individuels. Valider le format de la pointeuse et le calendrier avant activation.
- Script 33 sur dev — retrait de la validation RH historique des journaliers, sans suppression des dossiers antérieurs.

### Livraison 2026.12

La fusion manuelle dépend de la [recette et des contrôles de restauration](docs/livraison-2026-12.md). Les nouveaux modules continuent sur `feature/prochains-modules`.

Le suivi des départs et des justificatifs est centralisé dans Administration du personnel. Demandes et approbations ne présente que les interventions attendues.
