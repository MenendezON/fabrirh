import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DailyRequests } from "@/components/daily-requests";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ session: { user: { id: "a" } } }) }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ lang: "fr" }) }));
vi.mock("@/lib/format", () => ({ formatDate: String, formatDateTime: String }));
afterEach(() => {
  cleanup();
  rpc.mockReset();
});
function mount(items: unknown[] = [], focus = "") {
  rpc.mockResolvedValue({
    data: {
      me: "a",
      name: "Ali",
      create: true,
      departments: [{ id: "prod", name: "Production", parent: "Usine" }],
      people: [
        { id: null, name: "Moussa", number: "0212", unit: null },
        { id: "b", name: "Binta", number: "0120", unit: "Production" },
        { id: "c", name: "Cheikh", number: "0031", unit: "Usine" },
      ],
      items,
    },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DailyRequests focus={focus} />
    </QueryClientProvider>,
  );
}
it("soumet les responsables choisis sans usurper la date ni le demandeur", async () => {
  mount();
  fireEvent.click(await screen.findByText("+ Nouvelle demande"));
  for (const [label, value] of [
    ["Poste du journalier", "Agent"],

    ["Nombre de journaliers", "2"],
    ["Date de début", "2027-01-01"],
    ["Date de fin", "2027-01-02"],
  ]) {
    fireEvent.change(screen.getByLabelText(label!), { target: { value } });
  }
  const [dept, , hod, coo] = screen.getAllByRole("combobox");
  expect(screen.getAllByText("Binta (0120) · Production")).toHaveLength(2);
  expect(screen.getAllByText("Cheikh (0031) · Usine")).toHaveLength(2);
  for (const option of screen.getAllByText("Moussa (0212) — Sans compte actif"))
    expect(option).toBeEnabled();
  fireEvent.change(dept!, { target: { value: "prod" } });
  fireEvent.change(hod!, { target: { value: "0212" } });
  expect(hod).toHaveValue("0212");
  expect(screen.getByText(/Envoi bloqué/)).toBeInTheDocument();
  expect(screen.getByText("Soumettre au HOD")).toBeDisabled();
  fireEvent.change(hod!, { target: { value: "0120" } });
  fireEvent.change(coo!, { target: { value: "0120" } });
  expect(screen.getByText("Soumettre au HOD")).toBeDisabled();
  fireEvent.change(coo!, { target: { value: "0031" } });
  fireEvent.change(screen.getByLabelText("Date de début"), { target: { value: "2027-01-03" } });
  expect(screen.getByText(/La date de fin doit/)).toBeInTheDocument();
  expect(screen.getByText("Soumettre au HOD")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Date de fin"), { target: { value: "2027-01-03" } });
  expect(screen.getByText("Soumettre au HOD")).toBeEnabled();
  fireEvent.click(screen.getByText("Soumettre au HOD"));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("daily_requests", {
      op: "submit",
      body: {
        job: "Agent",
        quantity: "2",
        starts: "2027-01-03",
        ends: "2027-01-03",
        department_id: "prod",
        shift: "morning",
        hod: "b",
        coo: "c",
        note: "",
      },
    }),
  );
});
it("affiche le parcours et impose le motif du retour", async () => {
  mount([{ id: "x", rev: 3, stage: "hod", hod: "a", names: ["Eva", "Ali", "Cheikh"], events: [] }]);
  const button = await screen.findByText("Retourner au demandeur");
  expect(screen.getByText("En attente du HOD")).toBeTruthy();
  fireEvent.click(button);
  expect(rpc).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Corriger la quantité" } });
  fireEvent.click(button);
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("daily_requests", {
      op: "return",
      body: { id: "x", rev: 3, note: "Corriger la quantité" },
    }),
  );
});
it("valide aussi les dates après un retour au demandeur", async () => {
  mount([
    {
      id: "x",
      rev: 2,
      stage: "returned",
      requester: "a",
      hod: "b",
      coo: "c",
      names: ["Ali", "Binta", "Cheikh"],
      events: [],
      job: "Agent",
      department_id: "prod",
      quantity: 1,
      starts: "2027-01-05",
      ends: "2027-01-06",
      shift: "morning",
    },
  ]);
  const submit = await screen.findByText("Renvoyer au HOD");
  const end = screen.getByLabelText("Date de fin");
  expect(end).toHaveAttribute("min", "2027-01-05");
  fireEvent.change(end, { target: { value: "2027-01-04" } });
  expect(submit).toBeDisabled();
  fireEvent.change(end, { target: { value: "2027-01-05" } });
  expect(submit).toBeEnabled();
  fireEvent.click(submit);
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("daily_requests", {
      op: "submit",
      body: expect.objectContaining({ id: "x", rev: 2, hod: "b", coo: "c", ends: "2027-01-05" }),
    }),
  );
});
it("isole la demande ciblée par la notification", async () => {
  const item = { rev: 1, stage: "hod", hod: "a", names: ["Eva", "Ali", "Cheikh"], events: [] };
  mount(
    [
      { ...item, id: "x", job: "Cariste" },
      { ...item, id: "y", job: "Soudeur" },
    ],
    "x",
  );
  expect(await screen.findByText(/Cariste/)).toBeInTheDocument();
  expect(screen.queryByText(/Soudeur/)).not.toBeInTheDocument();
  expect(screen.getByText("Valider et transmettre au COO")).toBeEnabled();
});

it("enregistre automatiquement une demande incomplète sans la soumettre", async () => {
  mount();
  fireEvent.click(await screen.findByText("+ Nouvelle demande"));
  fireEvent.change(screen.getByLabelText("Poste du journalier"), {
    target: { value: "Conducteur" },
  });
  await waitFor(
    () =>
      expect(rpc).toHaveBeenCalledWith("request_tools", {
        op: "draft",
        body: { kind: "daily", data: expect.objectContaining({ job: "Conducteur" }) },
      }),
    { timeout: 3500 },
  );
  expect(rpc.mock.calls.some(([, v]) => v.op === "submit")).toBe(false);
});
it("affiche le réalisé et réserve la clôture au point focal", async () => {
  mount([
    {
      id: "d",
      rev: 8,
      stage: "confirmed",
      requester: "a",
      names: ["A", "H", "C"],
      events: [],
      attendance: { "2027-01-01": 2 },
      quantity: 3,
      starts: "2027-01-01",
      ends: "2027-01-01",
      order: { number: 42, rate: 500, supplier: "Test", pdf: true },
    },
  ]);
  await screen.findByText(/BT-000042/);
  expect(screen.getByText(/Réalisé/).textContent).toMatch(/2 × 500 FCFA/);
  expect(screen.queryByText("Clôturer")).toBeNull();
  expect(screen.getByText("Demander l’annulation")).toBeTruthy();
});
it("distingue les étapes de validation des dossiers en attente et approuvés", async () => {
  const row = {
    rev: 2,
    quantity: 10,
    job: "Balayeurs",
    department: "Maintenance",
    names: ["Eva", "Ali", "Cheikh"],
    events: [],
    starts: "2026-12-29",
    ends: "2026-12-31",
  };
  mount([
    { ...row, id: "first", stage: "coo" },
    { ...row, id: "second", stage: "approved" },
  ]);
  await screen.findByText("En attente du COO");
  expect(screen.getAllByText("Validé")).toHaveLength(5);
  expect(screen.getAllByText("En cours")).toHaveLength(1);
  expect(screen.getAllByText("Chef des opérations")).toHaveLength(2);
  expect(screen.getAllByText("Pièces jointes")).toHaveLength(2);
});
