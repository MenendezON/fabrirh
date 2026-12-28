# FabriRH • version candidate 2026.12-rc.1

La fusion de dev vers main reste manuelle. La référence de production observée le 26 décembre est 500122d4c97f7475e9fae424c9342dea1388f0cd (déploiement Vercel dpl_EevhJHTRDDxtpVzLZe3rGiJx8Z1h). Avant la fusion, consigner la référence alors active et le SHA exact de dev testé. Refaire les vérifications si l’une des branches évolue.

## Conditions de livraison

- Exiger une CI verte sur le commit candidat. Utiliser Node 24.15 ou plus récent dans la série 24 et npm ci. Vérifier la prévisualisation Vercel avec les utilisateurs de recette et un environnement distinct.
- Vérifier dans Supabase la date, le statut, la rétention et le point de restauration de la dernière sauvegarde. Conserver une copie protégée des objets Storage et des paramètres hors base, notamment les clés de déchiffrement. Restaurer dans un projet isolé sans envois sortants. Vérifier les effectifs, les droits, les documents et les demandes en attente. Consigner la durée et le résultat. Le test PGlite utilise exclusivement des données fictives.
- Comparer les scripts de docs/sql-manuel avec la base cible. Les ajouts sont 18-demandes, 19-demandes-drh, 20-dossier-unique, 21 à 24 puis 27 à 33. Préserver les scripts HCM, départs, sécurité et index déjà livrés. Contrôler définitions, droits et politiques avant de jouer uniquement les écarts validés. La présence des 22 noms de fonctions et des 18 relations ne garantit pas leur identité. Ne jamais lancer apply-all.sh ou le seed sur la production.
- Vérifier la recette des journaliers et voyages dans [la checklist](recette.md). Enregistrer les résultats sans données personnelles. Une réponse positive de Resend ne confirme pas la réception.

## Bons de travail

1. Suivre [les droits SQL et le paramétrage DRH](demandes.md). Créer le compte PostgreSQL dédié sans accès aux tables et vérifier la connexion TLS directe. Utiliser un serveur privé Linux avec systemd, Python 3.12 et une horloge synchronisée.
2. Installer le dossier scripts du commit validé dans /opt/fabrirh/scripts. Créer l’environnement avec `python3 -m venv /opt/fabrirh/.venv` puis `/opt/fabrirh/.venv/bin/pip install -r /opt/fabrirh/scripts/requirements-orders.txt`. Réserver les écritures à l’administrateur. Installer deploy/fabrirh-orders.service et deploy/fabrirh-orders.timer sous /etc/systemd/system. Vérifier avec `systemd-analyze verify /etc/systemd/system/fabrirh-orders.{service,timer}` dans Bash.
3. Dans /etc/fabrirh/orders.env (root, mode 0600), définir WORK_ORDER_DSN avec sslmode=verify-full et certificat racine, WORK_ORDER_FROM et RESEND_API_KEY. Ne jamais versionner ces valeurs. Vérifier le destinataire, les tarifs et les bons en attente avant activation.
4. Une fois la boîte de recette disponible et avec les deux variables Resend de recette chargées, exécuter `python -B scripts/recette_bons.py --envoyer-test resend@fabrirh.com --lot "$(uuidgen)"`. Conserver le même UUID pour une reprise immédiate du lot. Vérifier les deux messages, le PDF fictif et l’absence de pièce jointe pour l’annulation. Cette commande ne se connecte pas à la base.
5. Après validation des envois, exécuter `systemctl daemon-reload` puis `systemctl enable --now fabrirh-orders.timer`. Utiliser une seule planification. Contrôler `systemctl list-timers fabrirh-orders.timer` et `journalctl -u fabrirh-orders.service`. Le traitement prend au plus 20 bons par passage. Après huit échecs, contrôler la réception avant toute relance manuelle.

## Retour arrière

Si les accès, la confidentialité, les validations ou les envois régressent, suspendre les écritures concernées. Arrêter le minuteur avec `systemctl disable --now fabrirh-orders.timer` et vérifier la fin du traitement courant. Suspendre les autres tâches sortantes. Consigner les messages déjà acceptés pour éviter les doublons.

Dans Vercel, rétablir le dernier déploiement stable identifié avant fusion. Contrôler connexion, accès salarié, validation HOD et COO, pièces jointes et notifications. Préparer une PR d’annulation du changement Git. Conserver les ajouts SQL compatibles. Si des données sont affectées, valider une restauration isolée et réconcilier les opérations postérieures à la sauvegarde avant toute bascule autorisée. Ne jamais écraser directement la base active. Réactiver les tâches seulement après vérification des destinataires et de la file.
