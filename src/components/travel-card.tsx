import { useRef, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Plane,
  Check,
  Undo2,
  Clock3,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/lib/format";
import type { TravelDetails } from "./travel-form";

type Trip = {
  id: string;
  name: string;
  email: string;
  date: string;
  stage: string;
  details: TravelDetails;
  history: { at: string; actor: string; action: string; note: string }[];
};
function days(from: string, to: string) {
  const delta = Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10));
  return Number.isFinite(delta) && delta >= 0 ? delta / 86400000 : null;
}
function Stop({
  place,
  date,
  caption,
  arrival = false,
}: {
  place: string;
  date: string;
  caption: string;
  arrival?: boolean;
}) {
  const [city, ...region] = place.split(/\s+—\s+/);
  return (
    <div className={arrival ? "min-w-0 text-right" : "min-w-0"}>
      <p className="text-xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">
        {city}
      </p>
      <p className="mt-1 text-sm opacity-80">{region.join(" — ")}</p>
      {date && (
        <p className="mt-2 text-xs font-semibold sm:text-sm">
          {caption}{" "}
          <time dateTime={date} className="whitespace-nowrap">
            {formatDate(date)}
          </time>
        </p>
      )}
    </div>
  );
}
export function TravelCard({
  trip: r,
  fr,
  labels,
  focused,
  review,
  pending,
  onDecision,
  children,
}: {
  trip: Trip;
  fr: boolean;
  labels: Record<string, string>;
  focused: boolean;
  review: boolean;
  pending: boolean;
  onDecision: (op: "approve" | "reject", note: string) => void;
  children: ReactNode;
}) {
  const l = (a: string, b: string) => (fr ? a : b);
  const d = r.details;
  const note = useRef<HTMLTextAreaElement>(null);
  const name = r.name?.trim() || r.email?.split("@")[0] || l("Demandeur", "Requester");
  const words = name.split(/\s+/);
  const initials = (
    name.charAt(0) + (words.length > 1 ? words.at(-1)?.charAt(0) : "")
  ).toUpperCase();
  const nights = d.end ? days(d.start, d.end) : null;
  const delay = days(r.date, d.start);
  const waiting = r.stage === "manager";
  const stage = waiting
    ? l("En attente de validation du manager", "Awaiting manager approval")
    : (labels[r.stage] ?? r.stage);
  const badge = waiting
    ? "bg-warning/20 text-warning-foreground"
    : ["returned", "rejected", "cancelled"].includes(r.stage)
      ? "bg-destructive/10 text-destructive"
      : "bg-success/10 text-success";
  const type = d.end ? l("Aller-retour", "Round trip") : l("Aller simple", "One way");
  const names = d.beneficiaries?.map((p) => p.name).join(", ") || d.beneficiary;
  function decide(op: "approve" | "reject") {
    const field = note.current!;
    const comment = field.value.trim();
    if (op === "reject" && !comment) {
      field.setCustomValidity(l("Indiquez le motif du retour.", "Explain the requested changes."));
      field.reportValidity();
      return;
    }
    field.setCustomValidity("");
    onDecision(op, comment);
  }
  return (
    <details
      id={r.id}
      open={focused}
      className="group/trip scroll-mt-20 rounded-2xl border bg-card text-card-foreground shadow-sm"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-4 focus-visible:ring-2 focus-visible:ring-ring sm:gap-4 sm:px-7 sm:py-6 [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-sidebar text-sm font-bold text-sidebar-foreground sm:size-12"
        >
          {initials}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="min-w-0 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere] sm:text-sm">
            <strong className="block text-lg leading-tight text-foreground sm:text-xl">
              {name}
            </strong>
            <span className="block">{r.email}</span>
            {l("Demande de voyage", "Travel request")} #{r.id.slice(0, 8)} ·{" "}
            {l("Soumise le", "Submitted on")} {formatDate(r.date)}
            <span className="block font-medium text-foreground group-open/trip:hidden">
              {d.origin} → {d.destination}
            </span>
          </span>
          <span
            className={"w-fit shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold " + badge}
          >
            {stage}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open/trip:rotate-180"
        />
      </summary>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 bg-sidebar px-4 py-5 text-sidebar-foreground sm:grid-cols-[1fr_1.3fr_1fr] sm:items-start sm:px-7 sm:py-7">
        <Stop place={d.origin} date={d.start} caption={l("Départ le", "Depart")} />
        <div className="col-span-2 row-start-2 flex items-center gap-3 text-center text-xs font-medium sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:flex-col sm:gap-1 sm:pt-1 sm:text-sm">
          <span>{type}</span>
          <span aria-hidden className="flex w-full flex-1 items-center sm:flex-none">
            {d.end && <ArrowLeft className="-mr-2 size-4" />}
            <span className="flex-1 border-t border-dashed border-current/60" />
            <span className="mx-2 rounded-full bg-primary p-1.5 text-primary-foreground">
              <Plane className="size-4 rotate-45" />
            </span>
            <span className="flex-1 border-t border-dashed border-current/60" />
            <ArrowRight className="-ml-2 size-4" />
          </span>
          {nights !== null && (
            <span>
              {nights} {nights === 1 ? l("nuit", "night") : l("nuits", "nights")}
            </span>
          )}
        </div>
        <Stop place={d.destination} date={d.end} caption={l("Retour le", "Return")} arrival />
      </div>
      <div className="space-y-5 p-4 [overflow-wrap:anywhere] sm:p-7">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">{l("Motif", "Reason")}</dt>
            <dd className="mt-1 font-semibold">
              {d.reason}
              {d.comment && <span className="font-normal"> · {d.comment}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {l("Délai avant le départ", "Notice before departure")}
            </dt>
            <dd className="mt-1 font-semibold">
              {delay === null
                ? "—"
                : delay === 0
                  ? l("Départ le jour de la demande", "Same-day departure")
                  : delay +
                    " " +
                    (delay === 1 ? l("jour", "day") : l("jours", "days")) +
                    l(" à la soumission", " at submission")}
            </dd>
          </div>
          {names && (
            <div className="flex items-start gap-2 sm:col-span-2">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <UsersRound className="size-4" />
                {l("Bénéficiaires", "Travelers")}
              </dt>
              <dd className="font-medium">{names}</dd>
            </div>
          )}
        </dl>
        {children}
        {review && (
          <section className="space-y-4 rounded-xl bg-muted/60 p-4 sm:p-5">
            <h3 className="text-base font-bold">{l("Votre décision", "Your decision")}</h3>
            <label className="block">
              {l(
                "Commentaire (obligatoire pour retourner la demande)",
                "Comment (required to return the request)",
              )}
              <textarea
                ref={note}
                maxLength={500}
                rows={3}
                onChange={(e) => e.target.setCustomValidity("")}
                className="mt-2 block w-full rounded-lg border border-input bg-background p-3 focus-visible:ring-2 focus-visible:ring-ring"
                placeholder={l(
                  "Ex. Merci de préciser les dates du voyage.",
                  "Please clarify the travel dates.",
                )}
              />
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
              <Button
                type="button"
                className="h-11"
                variant="outline"
                disabled={pending}
                onClick={() => decide("reject")}
              >
                <Undo2 />
                {l("Retourner au demandeur", "Return to requester")}
              </Button>
              <Button
                type="button"
                className="h-11"
                disabled={pending}
                onClick={() => decide("approve")}
              >
                <Check />
                {l("Approuver la demande", "Approve request")}
              </Button>
            </div>
          </section>
        )}
        <section>
          <h3 className="mb-3 font-bold">{l("Historique", "History")}</h3>
          <ol className="ml-2 border-l pl-5">
            {r.history.map((h, i) => (
              <li key={i} className="relative pb-3 last:pb-0">
                <span
                  aria-hidden
                  className="absolute top-1.5 -left-[25px] size-2 rounded-full bg-primary ring-4 ring-card"
                />
                <strong>{labels[h.action] ?? h.action}</strong>
                {h.actor && " · " + h.actor}{" "}
                <span className="text-xs text-muted-foreground"> · {formatDateTime(h.at)}</span>
                {h.note && (
                  <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{h.note}</p>
                )}
              </li>
            ))}
            {waiting && (
              <li className="relative font-semibold">
                <Clock3 className="absolute top-0.5 -left-[29px] size-4 bg-card text-primary" />
                {l("Validation du manager en cours", "Manager review in progress")}
              </li>
            )}
          </ol>
        </section>
      </div>
    </details>
  );
}
