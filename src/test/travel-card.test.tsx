import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { TravelCard } from "@/components/travel-card";
afterEach(cleanup);
const trip = {
  id: "abc",
  name: "Awa Diallo",
  email: "test@example.org",
  date: "2026-12-26T19:54:00Z",
  stage: "manager",
  history: [],
  details: {
    start: "2027-01-01",
    end: "2027-01-16",
    reason: "Mission",
    comment: "",
    beneficiary: "Awa Diallo",
    origin: "Dakar — Sénégal",
    destination: "Casablanca — Maroc",
  },
};
it("présente les dates civiles et partage le commentaire entre les deux décisions", () => {
  const decide = vi.fn();
  render(
    <TravelCard trip={trip} fr focused labels={{}} review pending={false} onDecision={decide}>
      Pièces jointes
    </TravelCard>,
  );
  expect(screen.getByText("15 nuits")).toBeTruthy();
  expect(screen.getByText("6 jours à la soumission")).toBeTruthy();
  const note = screen.getByRole("textbox");
  fireEvent.change(note, { target: { value: "   " } });
  fireEvent.click(screen.getByText("Retourner au demandeur"));
  expect(decide).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Approuver la demande"));
  expect(decide).toHaveBeenCalledWith("approve", "");
  fireEvent.change(note, { target: { value: " Préciser les dates " } });
  fireEvent.click(screen.getByText("Retourner au demandeur"));
  expect(decide).toHaveBeenCalledWith("reject", "Préciser les dates");
});
it("masque les décisions et le retour en aller simple pour le demandeur", () => {
  render(
    <TravelCard
      trip={{ ...trip, details: { ...trip.details, end: "" } }}
      fr
      focused
      labels={{}}
      review={false}
      pending={false}
      onDecision={vi.fn()}
    >
      Pièces jointes
    </TravelCard>,
  );
  expect(screen.getByText("Aller simple")).toBeTruthy();
  expect(screen.queryByText(/Retour le|nuits|Votre décision/)).toBeNull();
});
