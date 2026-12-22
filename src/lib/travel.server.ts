import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { formatFCFA } from "@/lib/format";
import type { Json } from "@/integrations/supabase/types";

function secret(name: string) {
  const value = process.env[name];
  if (!value) throw new Error("Missing " + name);
  return value;
}
function sign(payload: string) {
  return createHmac("sha256", secret("TRAVEL_LINK_SECRET")).update(payload).digest("hex");
}
async function rpc(op: string, body: Json) {
  const { data, error } = await supabaseAdmin.rpc("fr_partner", { op, body });
  if (error) throw error;
  return data;
}
const respond = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export async function agencyAccess(request: Request) {
  try {
    const { token, op, terms, amount, date, comment } = await request.json();
    const [mail, expiry, mac] = String(token).split(".");
    if (
      !mail ||
      !expiry ||
      !mac ||
      !(Number(expiry) > Date.now()) ||
      !timingSafeEqual(Buffer.from(sign(mail + "." + expiry)), Buffer.from(mac)) ||
      !["open", "quote", "issued"].includes(op)
    )
      return respond(null, 403);
    return respond(await rpc(op, { mail, terms, amount, date, comment }));
  } catch {
    return respond(null, 400);
  }
}

type Job = {
  mail: string;
  email: string;
  ref: string;
  origin: string;
  destination: string;
  start: string;
  end: string;
  purchase: boolean;
  amount: number;
  terms: string;
  issued: number;
  beneficiary: string;
};
export async function deliver(request: Request) {
  if (request.headers.get("authorization") !== "Bearer " + secret("CRON_SECRET"))
    return respond(null, 403);
  const base = new URL(secret("TRAVEL_BASE_URL"));
  if (base.protocol !== "https:") throw new Error("HTTPS required");
  const from = secret("TRAVEL_FROM"),
    key = secret("RESEND_API_KEY");
  secret("TRAVEL_LINK_SECRET");
  let sent = 0,
    failed = 0;
  for (let i = 0; i < 10; i++) {
    const job = (await rpc("claim", {})) as Job | null;
    if (!job) break;
    try {
      const payload = job.mail + "." + (job.issued * 1000 + 7 * 86400000);
      const link = base.origin + "/agences#" + payload + "." + sign(payload);
      const subject =
        (job.purchase
          ? "Demande d’achat / Purchase request"
          : "Demande de devis / Request for quote") +
        " · " +
        job.ref;
      const text = [
        subject,
        job.origin + " → " + job.destination,
        job.start + (job.end ? " / " + job.end : ""),
        job.purchase
          ? "Offre retenue / Selected quote · " +
            formatFCFA(job.amount) +
            " · " +
            job.beneficiary +
            "\n" +
            job.terms
          : "",
        "Connexion privée / Private sign-in (7 jours / days)",
        link,
      ].join("\n");
      const result = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
          "Idempotency-Key": job.mail,
        },
        body: JSON.stringify({ from, to: [job.email], subject, text }),
        signal: AbortSignal.timeout(8000),
      });
      if (!result.ok) throw new Error("Delivery failed");
      await rpc("sent", { mail: job.mail });
      sent++;
    } catch {
      await rpc("failed", { mail: job.mail });
      failed++;
    }
    await new Promise((resolve) => setTimeout(resolve, 550));
  }
  return respond({ sent, failed }, failed ? 502 : 200);
}
