// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { agencyAccess, deliver } from "@/lib/travel.server";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rpc.mockReset();
});

it("lie la connexion au destinataire signé et refuse les opérations internes", async () => {
  vi.stubEnv("TRAVEL_BASE_URL", "https://example.org");
  for (const key of ["CRON_SECRET", "RESEND_API_KEY", "TRAVEL_LINK_SECRET", "TRAVEL_FROM"])
    vi.stubEnv(key, "test");
  const send = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", send);
  const url = "https://example.org/api/travel";
  expect((await deliver(new Request(url))).status).toBe(403);
  rpc
    .mockResolvedValueOnce({
      data: {
        issued: Math.floor(Date.now() / 1000),
        mail: "one",
        origin: "Dakar",
        destination: "Paris",
        email: "agency@example.org",
        beneficiary: "Passenger A",
      },
    })
    .mockResolvedValueOnce({ data: true })
    .mockResolvedValueOnce({ data: null });
  await deliver(new Request(url, { headers: { authorization: "Bearer test" } }));
  const message = JSON.parse(send.mock.calls[0]![1].body);
  expect(message.text).not.toContain("Passenger A");
  const token = message.text.split("#")[1];
  const login = (value: string, op: string) =>
    agencyAccess(
      new Request(url, {
        method: "POST",
        body: JSON.stringify({ token: value, op, mail: "another" }),
      }),
    );
  rpc.mockResolvedValue({ data: true });
  expect((await login(token, "open")).status).toBe(200);
  expect(rpc).toHaveBeenLastCalledWith(
    "fr_partner",
    expect.objectContaining({ body: expect.objectContaining({ mail: "one" }) }),
  );
  expect((await login(token.replace("one", "two"), "quote")).status).toBe(403);
  expect((await login(token, "claim")).status).toBe(403);
  expect((await login("one.1.bad", "open")).status).toBe(403);
});
