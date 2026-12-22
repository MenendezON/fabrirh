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
function mount(items: unknown[] = []) {
  rpc.mockResolvedValue({
    data: {
      me: "a",
      name: "Ali",
      create: true,
      departments: [{ id: "prod", name: "Production", parent: "Usine" }],
      people: [
        { id: "b", name: "Binta", unit: "Production" },
        { id: "c", name: "Cheikh", unit: "Usine" },
      ],
      items,
    },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DailyRequests />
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
  expect(screen.getAllByText("Binta · Production")).toHaveLength(2);
  expect(screen.getAllByText("Cheikh · Usine")).toHaveLength(2);
  fireEvent.change(dept!, { target: { value: "prod" } });
  fireEvent.change(hod!, { target: { value: "b" } });
  fireEvent.change(coo!, { target: { value: "c" } });
  fireEvent.click(screen.getByText("Soumettre au HOD"));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("daily_requests", {
      op: "submit",
      body: {
        job: "Agent",
        quantity: "2",
        starts: "2027-01-01",
        ends: "2027-01-02",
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
