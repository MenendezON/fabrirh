const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** L'adresse professionnelle valide est prioritaire, sinon l'adresse personnelle valide. */
export function preferredInviteEmail(employee: {
  professional_email: string | null;
  email: string | null;
}): string | null {
  for (const value of [employee.professional_email, employee.email]) {
    const email = (value ?? "").trim().toLowerCase();
    if (EMAIL.test(email)) return email;
  }
  return null;
}
