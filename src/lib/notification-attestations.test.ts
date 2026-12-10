import { describe, expect, it } from "vitest";

import { describeNotification } from "@/lib/contracts";

describe("describeNotification — attestations", () => {
  it("décrit une nouvelle demande à partir des données structurées", () => {
    const d = describeNotification({
      kind: "document_request",
      payload: {
        doc_kind: "attestation_conge",
        employee_name: "Awa Diop",
        title: "x",
        message: "y",
      },
    });
    expect(d.title).toBe("Demande d'attestation à traiter");
    expect(d.detail).toBe("Awa Diop — Attestation de congé");
  });
  it("décrit une décision avec la réponse RH", () => {
    const d = describeNotification({
      kind: "document_request_decision",
      payload: {
        doc_kind: "attestation_travail",
        fulfilled: true,
        review_note: "À retirer au bureau",
      },
    });
    expect(d.title).toBe("Votre attestation est prête");
    expect(d.detail).toBe("Attestation de travail — À retirer au bureau");
  });
  it("signale un refus", () => {
    const d = describeNotification({
      kind: "document_request_decision",
      payload: { doc_kind: "attestation_travail", fulfilled: false },
    });
    expect(d.title).toBe("Demande d'attestation refusée");
  });
  it("garde le titre et le message stockés pour les anciennes lignes", () => {
    const d = describeNotification({
      kind: "document_request",
      payload: { title: "Ancien titre", message: "Ancien message" },
    });
    expect(d).toEqual({ title: "Ancien titre", detail: "Ancien message" });
  });
});
