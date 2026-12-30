import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { it, expect, afterEach, vi } from "vitest";
import { NotificationBell } from "@/components/notification-bell";

const { navigate, mark, rows } = vi.hoisted(() => ({
  navigate: vi.fn(),
  mark: vi.fn(),
  rows: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/lib/contracts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/contracts")>()),
  notificationsQuery: { queryKey: ["notifications"], queryFn: rows },
  markNotificationsRead: mark,
  describeNotification: () => ({ title: "Demande RH" }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it.each([
  ["daily_request", true, false],
  ["daily_request", false, false],
  ["hr_request", true, false],
  ["hr_request", false, false],
  ["hr_request", true, true],
  ["hr_request", false, true],
] as const)("ouvre %s depuis la cloche (non lue %s)", async (kind, unread, overtime) => {
  const id = "12345678-1234-abcd-9876-123456789012";
  rows.mockResolvedValue([
    {
      id: "notification",
      kind,
      read_at: unread ? null : "2026-12-01",
      payload: { request_id: id, overtime },
    },
  ]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationBell />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button"));
  fireEvent.click(await screen.findByText("Demande RH"));
  expect(navigate).toHaveBeenCalledWith({
    to: "/demandes",
    hash: overtime ? "hs-" + id : kind === "daily_request" ? "daily-" + id : id,
  });
  await waitFor(() => expect(mark).toHaveBeenCalledTimes(unread ? 1 : 0));
});
