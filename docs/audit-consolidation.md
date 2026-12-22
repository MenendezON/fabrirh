# FabriRH · Audit de consolidation du 22 décembre 2026

La branche de référence est `main` au commit `95e4733`, après les fusions Demandes et HCM. Les contrôles locaux permettent de passer en recette isolée. Ils ne valident pas une mise en production.

## Résultats reproductibles

Après `npm ci`, lancer les contrôles suivants depuis la racine du dépôt.

| Commande | Résultat local |
| --- | --- |
| `npm test` | 32 fichiers, 262 tests réussis |
| `npm run test:sql` | HCM, départs et demandes réussis. 221 vérifications dans 13 suites historiques, zéro échec |
| `npx tsc --noEmit` | Aucune erreur |
| `npm run lint` | 0 erreur, 27 avertissements de rechargement à chaud React |
| `npm run build` | Compilation réussie. Certains fichiers JavaScript dépassent 500 ko après minification |

Les contrôles SQL reposent sur une base PGlite en mémoire, les simulations Supabase du dépôt et des données fictives. Le pilote rétablit la séquence des matricules entre les suites, car les séquences PostgreSQL survivent aux annulations de transaction. Le test d’épuisement ne perturbe donc plus les tests suivants.

## Correctifs et décisions

- Séparation du démarrage des tests Node et navigateur. Le scénario serveur de voyage s’exécute avec des appels réseau simulés.
- Import lié au plafond de durée des contrats et aux statuts des catégories. Le droit d’import provient de la matrice. Le contrôle signale les identités incomplètes et bloque les divergences sur un même matricule, y compris après ajout des zéros initiaux.
- Rétablissement du typage du client de l’API RH. Refus d’un niveau d’accès inconnu et contrôle de l’identifiant du dossier avant la consultation du salaire.
- Vérification commune des quatre scripts 18 et 19 après fusion. Test de demande d’heures supplémentaires couvrant le refus de l’auto-approbation et la validation par la DRH. Les scripts d’installation prennent en compte les numéros à deux chiffres après 19. Le banc local PostgreSQL s’arrête sur erreur de migration.
- Harmonisation du formatage, conversion du fichier de types UTF-16 en UTF-8 et régénération de l’arbre de routes par le build. Les écrans Demandes et MFA ont aussi été ajustés pour le rendu serveur et la traduction des erreurs.

## Avant ouverture aux utilisateurs

1. **IT** — réaliser une sauvegarde et une restauration de recette. Vérifier les migrations par nom complet, les types régénérés, les accès intersites, MFA et le stockage privé sur Supabase isolé. Ne jamais lancer le script de réinitialisation locale sur une base partagée.
2. **DRH et IT** — rapprocher un lot témoin Excel et CSV, contrôler Vault et tester le retrait des rôles après départ dans une session ouverte. Vérifier pg_cron, les comptes tiers et le dernier administrateur.
3. **RH et services concernés** — tester les parcours mobiles, les courriers sur relais de capture, l’OCR français, les offres des agences, les permissions des intervenants et les limites de charge.
4. **Développement** — mesurer les temps de chargement sur mobile avant de fractionner les fichiers volumineux. Séparer progressivement les exports non visuels des composants concernés par React Refresh.

Voir la [recette](recette.md), les [demandes](demandes.md), le [guide HCM](hcm.md) et la [feuille de route](../roadmap.md).
