import { beforeEach, describe, expect, it, vi } from "vitest";

const { adminFrom, inviteByEmail } = vi.hoisted(() => ({
  adminFrom: vi.fn(),
  inviteByEmail: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const chain = { middleware: () => chain, validator: () => chain, handler: (fn: unknown) => fn };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: adminFrom, auth: { admin: { inviteUserByEmail: inviteByEmail } } },
}));

import {
  inviteEmployees,
  listAccessRequests,
  type InviteEmployeesResult,
} from "@/lib/users.functions";

function query(data: unknown, error: unknown = null) {
  const result = Promise.resolve({ data, error });
  const q = {
    select: vi.fn(() => q),
    is: vi.fn(() => q),
    in: vi.fn(() => q),
    order: vi.fn(() => q),
    eq: vi.fn(() => q),
    not: vi.fn(() => q),
    update: vi.fn(() => q),
    range: vi.fn(() => result),
    limit: vi.fn(() => result),
    maybeSingle: vi.fn(() => result),
    then: result.then.bind(result),
    insert: vi.fn(() => result),
  };
  return q;
}
function context(authorized = true, requests: unknown[] = []) {
  const requestQuery = query(requests);
  return {
    userId: "actor",
    supabase: {
      rpc: vi.fn(async () => ({ data: authorized, error: null })),
      from: vi.fn(() => requestQuery),
    },
  };
}
type Context = ReturnType<typeof context>;
// Le mock de createServerFn renvoie le handler serveur plutôt que le proxy client.
const list = listAccessRequests as unknown as (args: { context: Context }) => Promise<unknown[]>;
const invite = inviteEmployees as unknown as (args: {
  context: Context;
  data: { dryRun: boolean; redirectTo: string };
}) => Promise<InviteEmployeesResult>;
const redirectTo = "https://example.com/reset-password";
const employee = {
  id: "e1",
  first_names: "Awa",
  last_name: "Test",
  matricule: "0001",
  professional_email: "awa@example.com",
  email: "private@example.com",
};
const request = {
  id: "r1",
  employee_id: "e1",
  status: "pending",
  note: null,
  created_at: "2026-12-15",
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("listAccessRequests", () => {
  it("refuse un utilisateur non autorisé avant toute lecture privilégiée", async () => {
    await expect(list({ context: context(false) })).rejects.toThrow(/Accès refusé/);
    expect(adminFrom).not.toHaveBeenCalled();
  });
  it("complète uniquement les demandes visibles et masque l'adresse personnelle non utilisée", async () => {
    const employeeQuery = query([employee]);
    adminFrom.mockReturnValue(employeeQuery);
    const result = await list({
      context: context(true, [request, { ...request, id: "r2", status: "approved" }]),
    });
    expect(employeeQuery.in).toHaveBeenCalledWith("id", ["e1"]);
    expect(result).toEqual([
      {
        id: "r1",
        status: "pending",
        note: null,
        created_at: "2026-12-15",
        employee: { name: "Awa Test", matricule: "0001", invitationEmail: "awa@example.com" },
      },
      {
        id: "r2",
        status: "approved",
        note: null,
        created_at: "2026-12-15",
        employee: { name: "Awa Test", matricule: "0001", invitationEmail: null },
      },
    ]);
  });
  it("distingue une erreur de lecture d'une fiche dépourvue d'adresse", async () => {
    adminFrom.mockReturnValue(query(null, { message: "permission denied" }));
    await expect(list({ context: context(true, [request]) })).rejects.toThrow(
      /Impossible de lire les coordonnées/,
    );
  });
});

describe("inviteEmployees", () => {
  it("simule les invitations sans envoyer d'e-mails et décompte les comptes liés", async () => {
    adminFrom.mockImplementation((table: string) =>
      table === "v_employee_current"
        ? query([
            { ...employee, employee_id: "e1" },
            { ...employee, employee_id: "e2" },
            { ...employee, employee_id: "e3", email: null, professional_email: null },
          ])
        : query([{ employee_id: "e2" }]),
    );
    const result = await invite({ context: context(), data: { dryRun: true, redirectTo } });
    expect(result).toMatchObject({ eligible: 1, alreadyLinked: 1, noEmail: 1, invited: 0 });
    expect(inviteByEmail).not.toHaveBeenCalled();
  });
  it("ne prépare pas d'invitation si la lecture des comptes associés échoue", async () => {
    adminFrom.mockImplementation((table: string) =>
      table === "v_employee_current"
        ? query([{ ...employee, employee_id: "e1" }])
        : query(null, { message: "permission denied" }),
    );
    await expect(
      invite({ context: context(), data: { dryRun: true, redirectTo } }),
    ).rejects.toThrow(/Impossible de vérifier les comptes/);
    expect(inviteByEmail).not.toHaveBeenCalled();
  });
  it("ne compte pas un succès et ne réattribue pas un compte lié à un autre dossier", async () => {
    const differentProfile = query({ employee_id: "e-other" });
    const links = query([]);
    adminFrom.mockImplementation((table: string) =>
      table === "v_employee_current"
        ? query([{ ...employee, employee_id: "e1" }])
        : table === "audit_log"
          ? query(null)
          : links,
    );
    inviteByEmail.mockImplementation(async () => {
      adminFrom.mockImplementation((table: string) =>
        table === "profiles" ? differentProfile : query(null),
      );
      return { data: { user: { id: "account" } }, error: null };
    });
    const result = await invite({ context: context(), data: { dryRun: false, redirectTo } });
    expect(result).toMatchObject({ invited: 0, linked: 0, failed: [{ name: "Awa Test" }] });
    expect(differentProfile.update).not.toHaveBeenCalled();
  });
});
