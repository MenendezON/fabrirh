import { describe, expect, it } from "vitest";
import { expiry, sections, fields, labels } from "./model";

describe("HCM", () => {
  it("conserve le dernier jour disponible sans décaler au mois suivant", () => {
    expect(expiry("2024-01-31", 1)).toBe("2024-02-29");
    expect(expiry("2024-02-29", 12)).toBe("2025-02-28");
  });
  it("chaque fiche possède une définition et des libellés", () => {
    for (const key of Object.values(sections).flat()) {
      expect(fields[key]?.[0]).toBeTruthy();
      for (const input of fields[key]!.slice(1))
        expect(labels[input]).toBeTruthy();
    }
  });
});
