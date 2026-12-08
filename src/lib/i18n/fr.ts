/**
 * Textes de l'interface en français : langue par défaut et SOURCE des clés.
 * `en.ts` doit définir exactement les mêmes clés (le compilateur le vérifie).
 * Paramètres : `{nom}` dans le texte, valeur passée à `t(clé, { nom: … })`.
 */
export const fr = {
  // Langue
  "lang.label": "Langue",
  "lang.fr": "Français",
  "lang.en": "English",

  // Navigation
  "nav.main": "Navigation principale",
  "nav.home": "Accueil",
  "nav.profile": "Mon profil",
  "nav.dashboards": "Tableaux de bord",
  "nav.employees": "Employés",
  "nav.contactRequests": "Demandes de coordonnées",
  "nav.accessRequests": "Demandes d'accès",
  "nav.orgChart": "Organigramme",
  "nav.contractEnds": "Fins de contrat",
  "nav.retirements": "Retraites",
  "nav.toRegularize": "À régulariser",
  "nav.hrSettings": "Paramètres RH",
  "nav.users": "Utilisateurs",
  "nav.permissions": "Permissions",
  "nav.auditLog": "Journal d'audit",
  "nav.documentAccess": "Accès aux documents",
  "nav.apiKeys": "API et clés",
  "nav.apiDocs": "Documentation API",
  "nav.documentation": "Documentation",
  "nav.guide": "Guide d'utilisation",

  // Rôles
  "role.admin_it": "Administrateur IT",
  "role.drh": "DRH",
  "role.gestionnaire_rh": "Gestionnaire RH",
  "role.paie": "Paie",
  "role.manager": "Manager",
  "role.direction": "Direction",
  "role.auditeur": "Auditeur",
  "role.employe": "Employé",
  "role.admin_rh": "Administrateur RH (obsolète)",
  "role.none": "Sans rôle",

  // Structure de la page
  "shell.skipToContent": "Aller au contenu",
  "shell.openMenu": "Ouvrir le menu",
  "shell.menu": "Menu",
  "shell.loading": "Chargement…",
  "shell.signOut": "Se déconnecter",
  "shell.noRole.title": "Accès non attribué",
  "shell.noRole.body":
    "Votre compte n'a pas de rôle actif. Contactez l'administrateur RH pour obtenir un accès.",
  "guard.noPermission": "Votre rôle n'a pas accès à cette page.",
  "guard.adminOnly": "Cette page est réservée à l'administrateur RH.",

  // Erreurs générales
  "error.notFound.eyebrow": "Erreur 404",
  "error.notFound.title": "Page introuvable",
  "error.notFound.body":
    "Cette page n'existe pas ou a été déplacée. Vérifiez l'adresse, ou revenez à l'accueil.",
  "error.backHome": "Retour à l'accueil",
  "error.mySpace": "Mon espace",
  "error.crash.title": "Cette page ne s'est pas chargée",
  "error.crash.body":
    "Une erreur est survenue de notre côté. Vos données n'ont pas été modifiées. Réessayez, ou revenez à l'accueil.",
  "error.retry": "Réessayer",

  // Connexion
  "auth.eyebrow": "Accès réservé",
  "auth.title": "Connexion",
  "auth.accountsCreatedByAdmin": "Les comptes sont créés par l'administrateur RH.",
  "auth.email": "Adresse e-mail",
  "auth.password": "Mot de passe",
  "auth.forgot": "Mot de passe oublié ?",
  "auth.signIn": "Se connecter",
  "auth.invalidEmail": "Adresse e-mail invalide",
  "auth.passwordRequired": "Mot de passe requis",
  "auth.badCredentials": "E-mail ou mot de passe incorrect.",
  "auth.notActivated": "Compte non activé : utilisez le lien reçu par e-mail.",
  "auth.signInFailed": "Connexion impossible. Réessayez.",
  "auth.idleNotice": "Vous avez été déconnecté après une période d'inactivité.",
  "auth.backToSignIn": "Retour à la connexion",
  "auth.forgotTitle": "Mot de passe oublié",
  "auth.resetSent":
    "Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé. Pensez à vérifier les courriers indésirables.",
  "auth.sendLink": "Envoyer le lien",
  "auth.resetFailed": "Envoi impossible. Réessayez dans quelques minutes.",
  "auth.side.eyebrow": "Gestion du personnel",
  "auth.side.title": "Chaque matricule, chaque contrat, au même endroit.",
  "auth.side.body":
    "L'outil de suivi du personnel de Fabrimétal Sénégal, accessible depuis le bureau comme depuis l'atelier.",

  // Export des listes
  "export.csv": "CSV",
  "export.excel": "Excel",
  "export.csvLabel": "Exporter la liste en CSV",
  "export.excelLabel": "Exporter la liste en Excel",
  "export.pageOnly":
    "Exporte la page affichée ; changez de page ou de filtre pour exporter la suite.",

  // Nouvel employé
  "newEmployee.title": "Nouvel employé",
  "newEmployee.description":
    "Créez le dossier, puis ajoutez le poste, le contrat et les documents depuis sa fiche.",
  "newEmployee.matricule": "Matricule",
  "newEmployee.matriculeAuto": "Automatique",
  "newEmployee.matriculeHint":
    "Attribué automatiquement à l'enregistrement (0001, 0002…). Permanent et unique.",
  "newEmployee.nationality": "Nationalité",
  "newEmployee.chooseCountry": "Choisir un pays",
} as const;

export type MessageKey = keyof typeof fr;
