import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/travel")({
  server: {
    handlers: {
      GET: async ({ request }) => (await import("@/lib/travel.server")).deliver(request),
      POST: async ({ request }) => (await import("@/lib/travel.server")).agencyAccess(request),
    },
  },
});
