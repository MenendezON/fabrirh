import { it, expect, vi } from "vitest";
import { cleanPunches, duration, readPunches } from "@/lib/overtime";
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({}) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const header = ["Matricule", "Date", "Début", "Fin"];
it("calcule les durées individuelles en minutes, y compris de nuit", () => {
  expect(duration("22:15", "02:30")).toBe(255);
  expect(duration("16:00", "18:15")).toBe(135);
});
it("normalise les matricules, dates, fractions Excel et absences", () => {
  expect(
    cleanPunches([
      header,
      [23, new Date("2026-12-30"), 0.5, 0.75],
      ["f0001", "30/12/2026", "abs", "abs"],
    ]),
  ).toEqual([
    { code: "0023", date: "2026-12-30", start: "12:00", end: "18:00" },
    { code: "F0001", date: "2026-12-30", start: "ABS", end: "ABS" },
  ]);
});
it("accepte le CSV de la pointeuse", async () => {
  const text = async () =>
    "Matricule;Date;Heure de début;Heure de fin\r\nF001;2026-12-30;8:00;17:30:00";
  expect(await readPunches({ name: "heures.csv", text } as File)).toEqual([
    { code: "F001", date: "2026-12-30", start: "08:00", end: "17:30" },
  ]);
});
it("refuse un doublon ou une heure mal formée", () => {
  const row = ["F002", "2026-12-30", "09:00", "10:00"];
  expect(() => cleanPunches([header, row, row])).toThrow();
  expect(() => cleanPunches([header, [...row.slice(0, 3), "24:01"]])).toThrow();
});
