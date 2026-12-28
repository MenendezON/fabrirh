import { workLabels } from "@/lib/work-labels";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { download, tools } from "@/lib/request-tools";

export type WorkBoard = {
  me: string;
  admin?: boolean;
  focal?: boolean;
  staff?: { id: string; name: string }[];
  config?: {
    lead_id: string;
    backups: string[];
    acting: string | null;
    rate: number;
    supplier: string;
    email: string;
  };
};
export type WorkItem = {
  id: string;
  requester: string;
  quantity: number;
  starts: string;
  ends: string;
  stage:
    | "returned"
    | "hod"
    | "coo"
    | "approved"
    | "sending"
    | "running"
    | "cancel_pending"
    | "confirmed"
    | "cancelled"
    | "closed";
  attendance?: Record<string, number>;
  order?: {
    number: number;
    rate: number;
    supplier: string;
    sent: string | null;
    pdf: boolean;
    failed: boolean;
    cancellation_sent: string | null;
  };
};
const field = "block w-full rounded-md border bg-background p-2";
export function DailyConfig({ board, refresh }: { board: WorkBoard; refresh: () => void }) {
  const fr = useI18n().lang === "fr",
    c = board.config;
  const [msg, set] = useState("");
  const [busy, wait] = useState(false);
  const options = board.staff?.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));
  return (
    <details className="rounded-lg border p-4">
      <summary className="cursor-pointer font-medium">
        {fr ? "Point focal et prestataire" : "Coordinator and supplier"}
      </summary>
      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (
            !window.confirm(
              fr
                ? "Confirmer ce destinataire pour les prochains bons de travail ?"
                : "Confirm recipient for future work orders?",
            )
          )
            return;
          wait(true);
          try {
            await tools("configure", {
              ...Object.fromEntries(Array.from(data, ([k, v]) => [k, String(v)])),
              backups: data.getAll("backups").map(String),
            });
            set(fr ? "Configuration enregistrée" : "Settings saved");
            refresh();
          } catch {
            set(
              fr
                ? "Vérifiez les coordonnées et les remplaçants."
                : "Check contact details and substitutes.",
            );
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          {fr ? "Titulaire" : "Coordinator"}
          <select name="lead" className={field} required defaultValue={c?.lead_id ?? ""}>
            <option value="">—</option>
            {options}
          </select>
        </label>
        <label>
          {fr ? "Remplaçants" : "Substitutes"}
          <select multiple name="backups" className={field} defaultValue={c?.backups ?? []}>
            {options}
          </select>
        </label>
        <label>
          {fr ? "Intérim actif parmi les remplaçants" : "Acting substitute"}
          <select name="acting" className={field} defaultValue={c?.acting ?? ""}>
            <option value="">—</option>
            {options}
          </select>
        </label>
        <label>
          {fr ? "Prestataire" : "Supplier"}
          <input
            required
            className={field}
            name="supplier"
            maxLength={120}
            defaultValue={c?.supplier}
          />
        </label>
        <label>
          E-mail
          <input required className={field} name="email" type="email" defaultValue={c?.email} />
        </label>
        <label>
          {fr ? "Tarif par personne et par jour (FCFA)" : "Daily rate per worker (FCFA)"}
          <input
            required
            className={field}
            name="rate"
            type="number"
            min="1"
            defaultValue={c?.rate}
          />
        </label>
        <Button disabled={busy}>{fr ? "Enregistrer" : "Save"}</Button>
        <span role="status">{msg}</span>
      </form>
    </details>
  );
}
export function Execution({
  d,
  board,
  pending,
  act,
}: {
  d: WorkItem;
  board: WorkBoard;
  pending: boolean;
  act: (op: string, fields: Record<string, string>) => void;
}) {
  const fr = useI18n().lang === "fr",
    labels = workLabels(fr),
    own = board.me === d.requester,
    focal = board.focal && !own;
  const o = d.order,
    stage = d.stage;
  const [error, fail] = useState(false);
  const days = 1 + (Date.parse(d.ends) - Date.parse(d.starts)) / 86400000;
  const entries = Object.entries(d.attendance ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const actual = entries.reduce((n, [, v]) => n + v, 0);
  const money = (n: number) => n.toLocaleString(fr ? "fr-FR" : "en-US") + " FCFA";
  function action(op: string, title = labels[op], reason = false) {
    return (
      <Button
        type="button"
        variant={reason ? "outline" : "default"}
        disabled={pending}
        onClick={() => {
          const note = reason
            ? window.prompt(fr ? "Motif obligatoire" : "Reason required")?.trim()
            : "";
          if (reason && !note) return;
          if (!reason && !window.confirm((title ?? op) + " ?")) return;
          act(op, { note: note ?? "" });
        }}
      >
        {title}
      </Button>
    );
  }
  return (
    <div className="space-y-3 has-[>div:only-child:empty]:hidden">
      {o && (
        <section className="rounded-lg border bg-muted/30 p-3 text-sm">
          <strong>
            BT-{String(o.number).padStart(6, "0")} · {o.supplier}
          </strong>
          <p>
            {d.quantity} × {days} × {money(o.rate)} = {money(o.rate * days * d.quantity)}
          </p>
          <p>
            {fr ? "Réalisé" : "Actual"} · {actual} × {money(o.rate)} = {money(actual * o.rate)}
          </p>
          {o.sent && (
            <p>
              {labels["transmit"]} · {new Date(o.sent).toLocaleString()}
            </p>
          )}
          {o.cancellation_sent && <p>{labels["cancel_sent"]}</p>}
          {o.failed && (
            <p role="alert">
              {fr
                ? "Erreur de traitement. Vérifier le service des bons de travail."
                : "Processing failed. Check the work order service."}
            </p>
          )}
          {o.pdf ? (
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                try {
                  const raw = await tools("pdf", { id: d.id });
                  if (typeof raw !== "string") throw Error();
                  download(
                    new Blob([Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))], {
                      type: "application/pdf",
                    }),
                    "BT-" + o.number + ".pdf",
                  );
                } catch {
                  fail(true);
                }
              }}
            >
              {fr ? "Télécharger le bon PDF" : "Download PDF"}
            </Button>
          ) : (
            stage !== "cancelled" && <p>{fr ? "PDF en préparation" : "Preparing PDF"}</p>
          )}
          {error && <p role="alert">{fr ? "Téléchargement impossible" : "Download failed"}</p>}
        </section>
      )}
      {stage === "approved" && !o && (board.admin || own || focal) && (
        <p>{fr ? "En attente de configuration RH" : "Awaiting HR configuration"}</p>
      )}
      {entries.length > 0 && (
        <details>
          <summary>
            {fr ? "Pointage quotidien" : "Daily attendance"} · {entries.length}/{days}
          </summary>
          <table className="w-full text-left">
            <thead>
              <tr>
                <th>Date</th>
                <th>{fr ? "Prévus" : "Expected"}</th>
                <th>{fr ? "Présents" : "Present"}</th>
                <th>{fr ? "Écart" : "Variance"}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(([date, n]) => (
                <tr key={date}>
                  <td>{date}</td>
                  <td>{d.quantity}</td>
                  <td>{n}</td>
                  <td>{n - d.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {stage === "running" && (own || focal) && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            act("attendance", {
              day: String(data.get("day")),
              present: String(data.get("present")),
            });
          }}
        >
          <label>
            Date
            <input
              className={field}
              name="day"
              type="date"
              required
              min={d.starts}
              max={[d.ends, new Date().toISOString().slice(0, 10)].sort()[0]}
            />
          </label>
          <label>
            {fr ? "Présents" : "Present"}
            <input
              className={field}
              name="present"
              type="number"
              required
              min={0}
              max={d.quantity}
            />
          </label>
          <Button disabled={pending}>{fr ? "Enregistrer le pointage" : "Save attendance"}</Button>
        </form>
      )}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {own &&
          ["hod", "coo", "returned", "approved", "sending", "running", "confirmed"].includes(
            stage,
          ) &&
          action(
            "cancel",
            ["running", "confirmed"].includes(stage)
              ? labels["cancel"]
              : fr
                ? "Annuler la demande"
                : "Cancel request",
            true,
          )}
        {focal &&
          stage === "approved" &&
          o &&
          action(
            "take",
            fr ? "Prendre en charge et envoyer le bon" : "Take ownership and email order",
          )}
        {focal && stage === "cancel_pending" && (
          <>
            {action("accept_cancel", undefined, true)}
            {action("deny_cancel", undefined, true)}
          </>
        )}
        {stage === "running" && own && entries.length === days && action("confirm")}
        {stage === "confirmed" && focal && action("close")}
      </div>
    </div>
  );
}
