# Documentation FabriRH

Branche `feature/prochains-modules` · 27 décembre 2026

## Trouver une procédure

| Besoin | Document |
| --- | --- |
| Utiliser FabriRH, du premier accès au départ du salarié | [Guide d’utilisation](guide-utilisation.md) |
| Paramétrer les circuits de voyage, de journaliers et les bons de travail | [Demandes](demandes.md) |
| Gérer les données sensibles, les imports et les indicateurs | [Fonctions HCM](hcm.md) |
| Consommer les données depuis un outil externe | [API](api.md) · [Export CSV](exemples/export-csv.sh) · [Power BI](exemples/powerbi-employes.pq) |
| Installer et mettre à niveau une instance | [Hébergement](hebergement.md) · [Ordre des scripts SQL](sql-manuel/README.md) |
| Tester les parcours et les droits par rôle | [Recette](recette.md) · [Qualité web](qualite-web.md) |
| Contrôler les sauvegardes, les bons et le retour arrière | [Livraison de la version candidate de dev](livraison-2026-12.md) |

## Où suivre un départ sur cette branche ?

Ouvrir **Administration du personnel → Gestion des départs** (`/departs`). La DRH peut ouvrir un dossier sur cette page ou depuis **Fiche salarié → Contrats et sortie**. Dans **Demandes et approbations**, chaque intervenant retrouve uniquement les validations et quitus qui lui restent à traiter. Un contrôle rouvert réapparaît. Les dossiers terminés restent consultables dans la gestion des départs selon les droits.

## Avant de livrer

Valider le commit exact sur une base isolée. Les tests automatiques utilisent des données fictives. Conserver séparément la preuve de restauration de la sauvegarde cible, la validation métier des rôles et la confirmation de réception des messages de recette. Les cases de la checklist restent à renseigner à chaque livraison.
