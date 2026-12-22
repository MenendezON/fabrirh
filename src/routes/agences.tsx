import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDate, formatFCFA } from "@/lib/format";

export const Route = createFileRoute("/agences")({ component: Portal, ssr: false });
type Quote = {
  name: string;
  ref: string;
  origin: string;
  destination: string;
  start: string;
  end: string;
  issued: boolean;
  beneficiary: string;
  purchase: boolean;
  closed: boolean;
  amount: number;
  terms: string;
};
function Portal() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [data, set] = useState<Quote>();
  const [busy, wait] = useState(false);
  const [message, show] = useState("");
  async function run(form?: FormData) {
    wait(true);
    show("");
    try {
      const res = await fetch("/api/travel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          op: form ? (data?.purchase ? "issued" : "quote") : "open",
          date: form?.get("date"),
          comment: form?.get("comment"),
          amount: form?.get("amount"),
          terms: form?.get("terms"),
        }),
      });
      if (!res.ok) throw Error();
      if (form) {
        set(undefined);
        show(
          data?.purchase
            ? "Émission enregistrée / Issuance recorded"
            : "Offre enregistrée · Quote received",
        );
      } else set(await res.json());
    } catch {
      show(
        "Lien expiré, offre invalide ou consultation close · Invalid link, quote or closed request",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <main className="mx-auto max-w-xl space-y-5 p-6">
      <p className="font-semibold text-primary">FabriRH · Partenaires / Partners</p>
      <h1 className="text-2xl font-bold">Voyages / Travel</h1>
      {message && <p role="status">{message}</p>}
      {!data && (
        <Button disabled={busy} onClick={() => run()}>
          Se connecter / Sign in
        </Button>
      )}
      {data && (
        <section className="space-y-4 rounded-xl border p-5">
          <p>
            {data.name} · {data.ref}
          </p>
          <h2 className="text-xl font-semibold">
            {data.origin} → {data.destination}
          </h2>
          <p>
            {formatDate(data.start)} {data.end && " – " + formatDate(data.end)}
          </p>
          {data.purchase && (
            <strong>Demande d’achat / Purchase request · {data.beneficiary}</strong>
          )}
          {data.closed ? (
            <p>
              {data.amount ? formatFCFA(data.amount) + " · " + data.terms : "Clôturée / Closed"}
            </p>
          ) : (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                void run(new FormData(e.currentTarget));
              }}
            >
              <label>
                Total TTC / Total incl. tax (FCFA)
                <input
                  className="block w-full rounded border p-2"
                  type="number"
                  required
                  min="1"
                  name="amount"
                />
              </label>
              <label>
                Vols, horaires, bagages, validité et conditions / Flights, times, luggage, validity
                and terms
                <textarea
                  className="block w-full rounded border p-2"
                  required
                  maxLength={3000}
                  name="terms"
                />
              </label>
              <Button disabled={busy}>Soumettre définitivement / Submit final quote</Button>
            </form>
          )}
          {data.purchase && !data.issued && (
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void run(new FormData(e.currentTarget));
              }}
            >
              <label>
                Billet émis et envoyé le / Issued and emailed on{" "}
                <input required type="date" name="date" />
              </label>
              <label>
                Commentaires / Comments{" "}
                <input className="block w-full rounded border p-2" name="comment" maxLength={500} />
              </label>
              <Button disabled={busy}>Confirmer / Confirm</Button>
            </form>
          )}
          <a className="underline" href="/agences">
            Quitter / Exit
          </a>
        </section>
      )}
    </main>
  );
}
