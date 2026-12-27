import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { it, expect, vi } from "vitest";
import { Departures } from "@/hcm/departures";
const state = vi.hoisted(() => ({ roles: ["drh"], rpc: vi.fn() }));
vi.mock("@/hcm/departure-access", () => ({
  useDepartureAccess: () => ({
    user: { id: "me", employeeId: "self" },
    allowed: !!state.roles.length,
    roles: { data: state.roles },
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: state.rpc } }));
vi.mock("@/lib/org-chart", () => ({
  chartEmployeesQuery: {
    queryKey: ["staff"],
    queryFn: async () => [
      { employee_id: "self", first_names: "Moi" },
      { employee_id: "other", first_names: "Awa" },
    ],
  },
}));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ t: (s: string) => s }) }));
const record = {
  id: "1",
  name: "Awa",
  stage: "proposed",
  last_day: "2026-12-27",
  hired: "2021-01-01",
  tasks: ["hr"],
  events: [],
  canApprove: true,
};
function show(data: unknown[], roles = ["drh"], mode: "pending" | "desk" = "pending") {
  state.roles = roles;
  state.rpc.mockReset().mockResolvedValue({ data, error: null });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Departures mode={mode} active={mode === "desk"} />
    </QueryClientProvider>,
  );
}
it("réserve la validation à une autre DRH et garde la gestion hors des demandes", async () => {
  show([
    record,
    { ...record, id: "2", name: "Auteur", canApprove: false },
    { ...record, id: "3", name: "Clos", stage: "archived" },
  ]);
  fireEvent.click(await screen.findByText(/Awa/));
  expect(screen.getByText("Valider le départ")).toBeTruthy();
  expect(
    screen.queryByText(/Auteur|Clos|Annuler le départ|Historique|Préparer un départ/),
  ).toBeNull();
});
it("affiche uniquement les quitus encore attendus de cet intervenant", async () => {
  show(
    [
      { ...record, stage: "effective", tasks: ["it"] },
      {
        ...record,
        id: "2",
        name: "Fini",
        stage: "approved",
        tasks: ["it"],
        events: [{ task: "it", details: { ok: true } }],
      },
    ],
    ["admin_it"],
  );
  expect(await screen.findByText(/Informatique · En attente/)).toBeTruthy();
  expect(screen.queryByText(/Fini|Paie|Archiver le dossier complet/)).toBeNull();
});
it("permet la préparation depuis la gestion et exclut sa propre fiche", async () => {
  show([], ["drh"], "desk");
  fireEvent.click(await screen.findByText("Préparer un départ"));
  expect(await screen.findByText(/Awa/)).toBeTruthy();
  expect(screen.queryByText(/Moi/)).toBeNull();
});
it("refuse la page sans rôle habilité", () => {
  show([], [], "desk");
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(state.rpc).not.toHaveBeenCalled();
});
