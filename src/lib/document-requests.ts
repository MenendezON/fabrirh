import { z } from "zod";

import { labelMap, tr, trText } from "@/lib/i18n";

export const DOCUMENT_KINDS = ["attestation_travail", "attestation_conge"] as const;

export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_KIND_LABELS: Record<string, string> = labelMap("dkind", DOCUMENT_KINDS);

export const DOCUMENT_STATUS_LABELS: Record<string, string> = labelMap("dstatus", [
  "pending",
  "fulfilled",
  "rejected",
  "cancelled",
]);

export const documentRequestSchema = z
  .object({
    kind: z.enum(["attestation_travail", "attestation_conge"]),
    leaveStart: z.string(),
    leaveEnd: z.string(),
    note: z.string().trim().max(500, "500 caractères maximum."),
  })
  .superRefine((v, ctx) => {
    if (v.kind !== "attestation_conge") return;
    if (v.leaveStart && v.leaveEnd && v.leaveEnd < v.leaveStart) {
      ctx.addIssue({
        code: "custom",
        path: ["leaveEnd"],
        message: "La fin du congé doit suivre son début.",
      });
    }
  });

export type DocumentRequestForm = z.infer<typeof documentRequestSchema>;

/** Valeurs à enregistrer : la période n'existe que pour une attestation de congé. */
export function documentRequestRow(employeeId: string, v: DocumentRequestForm) {
  const conge = v.kind === "attestation_conge";
  return {
    employee_id: employeeId,
    kind: v.kind,
    leave_start: conge && v.leaveStart ? v.leaveStart : null,
    leave_end: conge && v.leaveEnd ? v.leaveEnd : null,
    note: v.note.trim() || null,
  };
}

/** Messages techniques de Postgres/PostgREST : jamais montrés tels quels à l'employé. */
const TECHNICAL = /violates|constraint|syntax|relation |column |JWT|PGRST|invalid input/i;

export function documentErrorMessage(e: unknown): string {
  const m =
    e instanceof Error
      ? e.message
      : typeof e === "object" && e && "message" in e
        ? String((e as { message: unknown }).message)
        : "";
  if (/one_pending|duplicate|unique/i.test(m)) {
    return tr("dre.alreadyPending");
  }
  if (/row-level security|permission denied|42501|droits/i.test(m)) {
    return tr("dre.forbidden");
  }
  // Les messages métier lisibles (RPC) sont traduits par leur forme française ; le reste reste générique.
  return m && !/^(Failed|Network|TypeError)/.test(m) && !TECHNICAL.test(m)
    ? trText(m)
    : tr("dre.generic");
}

/** Un refus doit se voir d'un coup d'œil ; une demande annulée reste discrète. */
export function documentStatusVariant(status: string): "secondary" | "destructive" | "outline" {
  if (status === "fulfilled") return "secondary";
  if (status === "rejected") return "destructive";
  return "outline";
}
