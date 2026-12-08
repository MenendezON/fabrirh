import type { MessageKey } from "./fr";

/** English interface texts. Every key of `fr.ts` must be defined here (checked by the compiler). */
export const en: Record<MessageKey, string> = {
  // Language
  "lang.label": "Language",
  "lang.fr": "Français",
  "lang.en": "English",

  // Navigation
  "nav.main": "Main navigation",
  "nav.home": "Home",
  "nav.profile": "My profile",
  "nav.dashboards": "Dashboards",
  "nav.employees": "Employees",
  "nav.contactRequests": "Contact detail requests",
  "nav.accessRequests": "Access requests",
  "nav.orgChart": "Organization chart",
  "nav.contractEnds": "Contract end dates",
  "nav.retirements": "Retirements",
  "nav.toRegularize": "To regularize",
  "nav.hrSettings": "HR settings",
  "nav.users": "Users",
  "nav.permissions": "Permissions",
  "nav.auditLog": "Audit log",
  "nav.documentAccess": "Document access",
  "nav.apiKeys": "API and keys",
  "nav.apiDocs": "API documentation",
  "nav.documentation": "Documentation",
  "nav.guide": "User guide",

  // Roles
  "role.admin_it": "IT administrator",
  "role.drh": "HR director",
  "role.gestionnaire_rh": "HR officer",
  "role.paie": "Payroll",
  "role.manager": "Manager",
  "role.direction": "Management",
  "role.auditeur": "Auditor",
  "role.employe": "Employee",
  "role.admin_rh": "HR administrator (obsolete)",
  "role.none": "No role",

  // Page structure
  "shell.skipToContent": "Skip to content",
  "shell.openMenu": "Open menu",
  "shell.menu": "Menu",
  "shell.loading": "Loading…",
  "shell.signOut": "Sign out",
  "shell.noRole.title": "No access assigned",
  "shell.noRole.body":
    "Your account has no active role. Contact the HR administrator to get access.",
  "guard.noPermission": "Your role does not have access to this page.",
  "guard.adminOnly": "This page is reserved for the HR administrator.",

  // General errors
  "error.notFound.eyebrow": "Error 404",
  "error.notFound.title": "Page not found",
  "error.notFound.body":
    "This page does not exist or has been moved. Check the address, or go back to the home page.",
  "error.backHome": "Back to home",
  "error.mySpace": "My space",
  "error.crash.title": "This page failed to load",
  "error.crash.body":
    "Something went wrong on our side. Your data has not been changed. Try again, or go back to the home page.",
  "error.retry": "Try again",

  // Sign in
  "auth.eyebrow": "Restricted access",
  "auth.title": "Sign in",
  "auth.accountsCreatedByAdmin": "Accounts are created by the HR administrator.",
  "auth.email": "Email address",
  "auth.password": "Password",
  "auth.forgot": "Forgot your password?",
  "auth.signIn": "Sign in",
  "auth.invalidEmail": "Invalid email address",
  "auth.passwordRequired": "Password required",
  "auth.badCredentials": "Incorrect email or password.",
  "auth.notActivated": "Account not activated: use the link you received by email.",
  "auth.signInFailed": "Unable to sign in. Please try again.",
  "auth.idleNotice": "You were signed out after a period of inactivity.",
  "auth.backToSignIn": "Back to sign in",
  "auth.forgotTitle": "Forgot your password",
  "auth.resetSent":
    "If an account exists for this address, a reset link has just been sent. Remember to check your spam folder.",
  "auth.sendLink": "Send the link",
  "auth.resetFailed": "Unable to send. Please try again in a few minutes.",
  "auth.side.eyebrow": "Staff management",
  "auth.side.title": "Every employee number, every contract, in one place.",
  "auth.side.body":
    "Fabrimétal Sénégal's staff tracking tool, available from the office as well as from the workshop.",

  // List export
  "export.csv": "CSV",
  "export.excel": "Excel",
  "export.csvLabel": "Export the list as CSV",
  "export.excelLabel": "Export the list as Excel",
  "export.pageOnly": "Exports the page shown; change page or filter to export the rest.",

  // New employee
  "newEmployee.title": "New employee",
  "newEmployee.description":
    "Create the record, then add the position, the contract and the documents from their file.",
  "newEmployee.matricule": "Employee number",
  "newEmployee.matriculeAuto": "Automatic",
  "newEmployee.matriculeHint":
    "Assigned automatically when you save (0001, 0002…). Permanent and unique.",
  "newEmployee.nationality": "Nationality",
  "newEmployee.chooseCountry": "Choose a country",
};
