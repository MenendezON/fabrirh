import { labelMap, tr } from "@/lib/i18n";

export const ACCESS_STATUS_LABELS: Record<string, string> = labelMap("reqstatus", [
  "pending",
  "approved",
  "rejected",
  "cancelled",
]);

/**
 * Message lisible pour une erreur d'accès / d'invitation. Une session sans double authentification
 * (aal1) donne des droits vides : on l'explique au lieu d'un message générique.
 */
export function accessErrorMessage(e: unknown): string {
  const m =
    e instanceof Error
      ? e.message
      : typeof e === "object" && e && "message" in e
        ? String((e as { message: unknown }).message)
        : "";
  if (/droits insuffisants|42501|permission denied|row-level security/i.test(m)) {
    return tr("acc.insufficient");
  }
  if (/unique|duplicate|one_pending/i.test(m))
    return tr("acc.alreadyPending");
  return m && !/^(Failed|Network|TypeError)/.test(m) ? m : tr("err.userFallback");
}
