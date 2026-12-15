import { describe, expect, it } from "vitest";
import { preferredInviteEmail } from "./invite-email";

describe("preferredInviteEmail", () => {
  it("préfère l’adresse professionnelle valide et normalise sa casse", () => {
    expect(
      preferredInviteEmail({
        professional_email: "  SalariE@company.test ",
        email: "personal@example.com",
      }),
    ).toBe("salarie@company.test");
  });
  it("utilise l’adresse personnelle si l’adresse professionnelle est vide ou invalide", () => {
    for (const professional_email of [null, " ", "incorrect"]) {
      expect(preferredInviteEmail({ professional_email, email: "personal@example.com" })).toBe(
        "personal@example.com",
      );
    }
  });
  it("n’accepte pas une adresse absente ou invalide", () => {
    expect(preferredInviteEmail({ professional_email: null, email: "incorrect" })).toBeNull();
  });
});
