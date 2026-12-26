import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ lang: "fr" }) }));
import { TravelForm } from "@/components/travel-form";
afterEach(() => {
  cleanup();
  rpc.mockReset();
});
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
it("associe chaque passeport au bon voyageur après retrait", async () => {
  rpc.mockResolvedValue({ error: null });
  const saved = vi.fn();
  render(<TravelForm email="test@example.org" onSaved={saved} />);
  expect(screen.queryByLabelText(/téléphone|pays de destination/i)).toBeNull();
  change("Nom complet ou matricule 1", "A");
  change("Numéro de passeport 1", "AA1");
  for (const i of [2, 3]) {
    fireEvent.click(screen.getByText(/Ajouter un bénéficiaire/));
    change("Nom complet ou matricule " + i, "Nom" + i);
    change("Numéro de passeport " + i, "BB" + i);
  }
  fireEvent.click(screen.getByText("Retirer le bénéficiaire 2"));
  change("Départ de", "Dakar");
  change("Arrivée", "Lomé");
  change("Date de départ", "2099-01-01");
  change("Motif", "Autre");
  fireEvent.click(screen.getByText("Soumettre la demande"));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(rpc.mock.calls[0]![1].body.details).toMatchObject({ tripType: "one_way", end: "" });
  expect(rpc.mock.calls[0]![1].body.details.beneficiaries).toEqual([
    { name: "A", passport: "AA1", previous: 0 },
    { name: "Nom3", passport: "BB3", previous: 2 },
  ]);
});
it("renvoie la référence et la version sans réafficher le passeport", async () => {
  rpc.mockResolvedValue({ error: null });
  const saved = vi.fn();
  render(
    <TravelForm
      email="test@example.org"
      onSaved={saved}
      request={{
        id: "ref",
        details: {
          version: 2,
          beneficiary: "A",
          beneficiaries: [{ name: "A" }],
          origin: "Dakar",
          destination: "Lomé",
          start: "2099-01-01",
          end: "",
          reason: "Autre",
          comment: "",
        },
      }}
    />,
  );
  fireEvent.click(screen.getByText("Corriger et renvoyer au supérieur"));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(rpc.mock.calls[0]![1]).toMatchObject({
    op: "resubmit",
    body: {
      id: "ref",
      version: 2,
      details: { beneficiaries: [{ name: "A", passport: "", previous: 0 }] },
    },
  });
});
it("complète uniquement le bénéficiaire sélectionné", async () => {
  rpc.mockResolvedValue({ data: ["TestVoyage Exemple"], error: null });
  render(<TravelForm email="test@example.org" onSaved={vi.fn()} />);
  change("Nom complet ou matricule 1", "Externe");
  fireEvent.blur(screen.getByLabelText("Nom complet ou matricule 1"));
  fireEvent.click(screen.getByText(/Ajouter un bénéficiaire/));
  change("Nom complet ou matricule 2", "testv");
  fireEvent.click(await screen.findByRole("option", { name: "TestVoyage Exemple" }));
  expect((screen.getByLabelText("Nom complet ou matricule 2") as HTMLInputElement).value).toBe(
    "TestVoyage Exemple",
  );
  expect((screen.getByLabelText("Nom complet ou matricule 1") as HTMLInputElement).value).toBe(
    "Externe",
  );
});
it("groupe les villes par pays et accepte un code IATA ou un nom sans accent", async () => {
  render(<TravelForm email="test@example.org" onSaved={vi.fn()} />);
  const origin = screen.getByLabelText("Départ de");
  const arrival = screen.getByLabelText("Arrivée");
  fireEvent.focus(origin);
  change("Départ de", "DSS");
  const dakar = await screen.findByRole(
    "option",
    { name: "Dakar, Sénégal, DKR, DSS" },
    { timeout: 4000 },
  );
  expect(screen.getByText("Sénégal")).toBeTruthy();
  fireEvent.click(dakar);
  fireEvent.blur(origin);
  fireEvent.focus(arrival);
  change("Arrivée", "lome");
  fireEvent.click(await screen.findByRole("option", { name: "Lomé, Togo, LFW" }));
  expect((origin as HTMLInputElement).value).toBe("Dakar — Sénégal");
  expect((arrival as HTMLInputElement).value).toBe("Lomé — Togo");
  change("Arrivée", "LFW");
  fireEvent.keyDown(arrival, { key: "ArrowDown" });
  fireEvent.keyDown(arrival, { key: "Enter" });
  expect((arrival as HTMLInputElement).value).toBe("Lomé — Togo");
});
it("exige une date de retour valide uniquement pour un aller-retour", () => {
  render(<TravelForm email="test@example.org" onSaved={vi.fn()} />);
  expect(screen.queryByLabelText(/Date de retour/)).toBeNull();
  fireEvent.click(screen.getByLabelText("Aller-retour"));
  change("Date de départ", "2099-01-10");
  const end = screen.getByLabelText(/Date de retour/) as HTMLInputElement;
  expect(end.validity.valueMissing).toBe(true);
  change("Date de retour (obligatoire)", "2099-01-09");
  expect(end.validity.rangeUnderflow).toBe(true);
  change("Date de retour (obligatoire)", "2099-01-10");
  expect(end.checkValidity()).toBe(true);
  fireEvent.click(screen.getByLabelText("Aller simple"));
  expect(screen.queryByLabelText(/Date de retour/)).toBeNull();
});
it("distingue un accès refusé et permet de réessayer par matricule", async () => {
  rpc
    .mockResolvedValueOnce({ error: { code: "42501" } })
    .mockResolvedValueOnce({ data: ["TestVoyage Exemple"], error: null });
  render(<TravelForm email="test@example.org" onSaved={vi.fn()} />);
  change("Nom complet ou matricule 1", "TestVoyage");
  await screen.findByText(/Accès à l’annuaire refusé/);
  change("Nom complet ou matricule 1", "VT0174");
  await screen.findByRole("option", { name: "TestVoyage Exemple" });
});

it("sauvegarde le brouillon de voyage sans aucun passeport", async () => {
  rpc.mockResolvedValue({ data: true, error: null });
  render(<TravelForm email="test@example.org" onSaved={vi.fn()} />);
  change("Nom complet ou matricule 1", "Voyageur");
  change("Numéro de passeport 1", "SECRET123");
  fireEvent.click(screen.getByText("Enregistrer le brouillon"));
  await screen.findByText("Brouillon enregistré");
  expect(rpc).toHaveBeenCalledWith("request_tools", {
    op: "draft",
    body: {
      kind: "travel",
      data: expect.objectContaining({ people: ["Voyageur"], tripType: "one_way" }),
    },
  });
  expect(JSON.stringify(rpc.mock.calls)).not.toContain("SECRET123");
});
