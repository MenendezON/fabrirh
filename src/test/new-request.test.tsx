import { it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { NewRequest } from "@/components/new-request";
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ lang: "fr" }) }));
it("conserve la saisie pendant le changement d’onglet", () => {
  render(
    <NewRequest
      travel={<input aria-label="Ville" />}
      daily={<input aria-label="Poste" />}
      extra={<p>Équipe</p>}
    />,
  );
  fireEvent.change(screen.getByLabelText("Ville"), { target: { value: "Dakar" } });
  for (const name of ["Journaliers", "Heures supp.", "Voyage"]) {
    const tab = screen.getByRole("tab", { name });
    fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
    expect(tab.getAttribute("aria-selected")).toBe("true");
  }
  expect((screen.getByLabelText("Ville") as HTMLInputElement).value).toBe("Dakar");
});
it("masque les formulaires sans autorisation", () => {
  render(<NewRequest travel={<p>Trajet</p>} daily={null} extra={false} />);
  expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Voyage"]);
});
