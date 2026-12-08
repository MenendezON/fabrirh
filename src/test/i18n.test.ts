import { describe, expect, it } from "vitest";

import { countryName, countryOptions, DEFAULT_COUNTRY } from "@/lib/countries";
import { DEFAULT_LANG, isLang, translate } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";
import { fr } from "@/lib/i18n/fr";

describe("langues", () => {
  it("le français est la langue par défaut", () => {
    expect(DEFAULT_LANG).toBe("fr");
    expect(isLang("fr")).toBe(true);
    expect(isLang("en")).toBe(true);
    expect(isLang("de")).toBe(false);
  });

  it("l'anglais définit exactement les mêmes clés que le français, sans texte vide", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(fr).sort());
    for (const [k, v] of Object.entries(en)) expect(v.trim(), k).not.toBe("");
    for (const [k, v] of Object.entries(fr)) expect(v.trim(), k).not.toBe("");
  });

  it("traduit et remplace les paramètres", () => {
    expect(translate("fr", "nav.employees")).toBe("Employés");
    expect(translate("en", "nav.employees")).toBe("Employees");
    expect(translate("fr", "role.drh")).toBe("DRH");
  });

  it("garde les mêmes paramètres {nom} dans les deux langues", () => {
    const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
    for (const k of Object.keys(fr) as (keyof typeof fr)[])
      expect(params(en[k]), k).toBe(params(fr[k]));
  });
});

describe("pays par défaut", () => {
  it("le Sénégal est le pays par défaut et la première option, dans les deux langues", () => {
    expect(DEFAULT_COUNTRY).toBe("SN");
    expect(countryOptions("fr")[0]).toEqual({ value: "SN", label: "Sénégal" });
    expect(countryOptions("en")[0]).toEqual({ value: "SN", label: "Senegal" });
    expect(countryName("FR", "en")).toBe("France");
    expect(countryName("DE", "fr")).toBe("Allemagne");
  });
});
