# Qualité web, confidentialité et états de l'interface

## Sécurité et confidentialité

- Les pages publiques `/confidentialite` et `/conditions` doivent être relues par les responsables compétents avant exploitation (durées de conservation, obligations locales et politique interne). Elles ne constituent pas une validation de conformité.
- La mesure d'audience Plausible se charge uniquement après consentement (« Accepter »), si `VITE_PLAUSIBLE_DOMAIN` est renseigné. Le lien « Gérer mes choix » permet de modifier le choix. Le stockage nécessaire à l'authentification et aux préférences reste distinct.
- HTTPS forcé hors local, HSTS, en-têtes `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` et `Permissions-Policy` sont gérés dans `src/lib/security-headers.ts` et `src/server.ts`. Une CSP stricte reste à étudier avec la stratégie de rendu serveur. Vérifier les en-têtes réels une fois le site déployé.
- Les secrets sont exclusivement serveur/outil SQL ; aucun `.env.local`, jeton ou export RH ne doit être versionné. RLS, MFA, permissions par rôle et périmètres protègent les données ; l'interface ne remplace pas l'autorisation réelle.
- Le menu de compte utilise seulement les données de l'utilisateur courant et les initiales, sans photo externe. La déconnexion volontaire annule les requêtes, efface le cache RH et les brouillons, ferme la session et redirige vers l'authentification.
- Les demandes d'accès sont lues avec la session de l'administrateur, puis enrichies côté serveur avec le minimum nécessaire. Le rôle serveur reçoit seulement le droit de lecture manquant sur la vue d'invitation (script 17), sans élargissement des droits RH des utilisateurs.

## Navigation et accessibilité

- Lien « Aller au contenu » au premier Tab ; focus visible, contrôles avec libellés accessibles et primitives Radix pour les menus/dialogues.
- Sur ordinateur et mobile, sélecteur FR/EN, cloche et avatar du compte se trouvent dans l'en-tête. Dans Mon compte, Entrée ouvre le menu, flèches naviguent, Échap referme le menu ; la déconnexion reste disponible pour un compte sans rôle. Le tiroir mobile ne contient plus un second bloc d'identité.
- Tester les menus, les tableaux, dialogues, exports et notifications sur écran large et téléphone, notamment 320 et 390 px, avec un nom/e-mail long. Vérifier absence de débordement de l'en-tête et menu de compte lisible.
- Utiliser `useI18n` et les dictionnaires FR/EN pour les nouveaux libellés ; les documents métier français ne sont pas automatiquement traduits.

## Référencement

Titres et descriptions (`src/lib/seo.ts`), image d'aperçu, favicon et manifeste, `robots.txt` et `sitemap.xml` avec l'adresse de la requête ou `VITE_SITE_URL`. Les pages connectées sont destinées à être non indexées ; le garde d'authentification reste la protection des données. Vérifier les balises et réponses sur la version déployée.

## États de l'interface

| État | Comportement attendu |
| --- | --- |
| Vide | `EmptyState` : expliquer ce que l'écran contiendra |
| Chargement | `ListSkeleton` ou `LoadingState` selon l'écran |
| Erreur | `ErrorState` ou message dédié et action Réessayer lorsque pertinente |
| Hors connexion | `OfflineBanner` |
| Réseau lent | progression et message Connexion lente selon le délai |
| Aucun résultat | `NoResults` : suggestions et effacement des filtres |
| Accès refusé | `PermissionDenied` : explication et retour |
| Session expirée | demande de reconnexion ; brouillons pris en charge pour les écrans concernés, effacés lors d'une déconnexion volontaire |
| Validation | message de validation près du champ (Zod/react-hook-form) |
| Invitations | chargement de la simulation, nombres éligibles/associés/sans adresse ; envoi bloqué si préparation en erreur ; compte rendu des échecs |
| Succès | confirmation de l'opération effectivement réussie, sans prétendre qu'un e-mail a été reçu |

## Antispam et API

Champ piège, délai minimum et temporisation croissante à la connexion et au mot de passe oublié : défense complémentaire côté navigateur, pas la limite d'authentification réelle. Un CAPTCHA éventuel requiert une configuration dédiée.

Swagger est accessible aux administrateurs IT ; la spécification OpenAPI est servie par une route serveur authentifiée. **Authorize** puis **Try it out** utilise une vraie clé et un vrai appel : utiliser une clé de test minimale, ne pas partager de clé dans une capture. Le limiteur d'API est en mémoire par instance, pas globalement distribué.

## Contrôles et limites

Les tests axe-core couvrent des états d'interface et le lien d'évitement ; compléter avec des audits de contraste, clavier et Lighthouse sur les pages principales et la version de production. Les tests de qualité vérifient aussi les liens internes, l'absence de secrets côté client et les routes publiques. Les mesures historiques de novembre 2026 (poids, audit de pages publiques) ne constituent pas un audit de la version actuelle.

Pour la modification du menu de compte, le contrôle navigateur avec données fictives a couvert les largeurs 1440, 390 et 320 px, l'ouverture du menu, les notifications, l'absence de débordement de l'en-tête et le retour vers `/auth` après déconnexion. L'ensemble des tests applicatifs, TypeScript et le build doivent être relancés avant chaque déploiement. Se reporter à `docs/recette.md` pour la validation réelle (MFA, Storage, e-mails, permissions et performances).
