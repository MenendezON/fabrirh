import { NewRequest } from "@/components/new-request";
import { TravelCard } from "@/components/travel-card";
import { DraftTools, RequestFiles } from "@/components/request-tools";
import { TravelForm, type TravelDetails } from "@/components/travel-form";
import { DailyRequests } from "@/components/daily-requests";
import { Departures } from "@/hcm/departures";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { requestId } from "@/lib/contracts";
import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/lib/permissions";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatDateTime, formatFCFA } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { Json } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/demandes")({ component: Requests });
type Person = {
  id: string;
  name: string;
  email?: string;
  enabled?: boolean | null;
  deputy?: boolean | null;
};
type Item = {
  id: string;
  owner: string;
  email: string;
  supervisor: string;
  name: string;
  date: string;
  kind: string;
  stage: string;
  details: TravelDetails & {
    names: string;
    hours: number;
  };
  winner: string;
  decision: string;
  quotes: {
    id: string;
    name: string;
    amount: number;
    terms: string;
    sent: string;
    attempts: number;
  }[];
  history: { at: string; actor: string; action: string; note: string }[];
};
type Board = {
  drafts?: {
    travel?: TravelDetails & { people?: string[] };
    extra?: { start: string; reason: string; hours: string; team: string[]; comment: string };
  };
  me: string;
  admin: boolean;
  handler: boolean;
  manager: boolean;
  director: boolean;
  hr: boolean;
  min: number;
  max: number;
  team: Person[];
  staff: Person[];
  agencies: Person[];
  rows: Item[];
};
const field = "block w-full rounded-md border bg-background px-3 py-2 text-sm";
const panel = "space-y-4 rounded-xl border bg-card p-5 shadow-sm";
function Requests() {
  const hash = useLocation({ select: (location) => location.hash });
  const focus = requestId(hash);
  const daily = hash.startsWith("daily-") ? requestId(hash.slice(6)) : null;
  const { canBeyondSelf } = usePermissions();
  const { t, lang } = useI18n();
  if (daily)
    return (
      <main className="mx-auto max-w-5xl space-y-5 p-4 text-sm">
        <h1 className="text-2xl font-bold">{t("nav.requests")}</h1>
        <Button asChild variant="outline">
          <Link to="/demandes" hash="">
            {lang === "fr" ? "Toutes les demandes" : "All requests"}
          </Link>
        </Button>
        <DailyRequests key={daily} focus={daily} />
      </main>
    );
  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <h1 className="text-2xl font-bold">{t("nav.requests")}</h1>
        <nav className="flex flex-wrap gap-2" aria-label={t("nav.requests")}>
          {canBeyondSelf("employees", "edit") && (
            <>
              <Button asChild variant="outline" size="sm">
                <Link to="/demandes-coordonnees">{t("nav.contactRequests")}</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/demandes-attestations">{t("nav.docRequests")}</Link>
              </Button>
            </>
          )}
          {canBeyondSelf("users", "create") && (
            <Button asChild variant="outline" size="sm">
              <Link to="/demandes-acces">{t("nav.accessRequests")}</Link>
            </Button>
          )}
        </nav>
      </header>
      <Departures mode="pending" />
      <RequestBoard key={focus ?? "all"} focus={focus} />
    </main>
  );
}
function ContractInbox() {
  const { t } = useI18n();
  const { session } = useAuth();
  const inbox = useQuery({
    queryKey: ["hcm", "pending", session?.user.id],
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("fiche_records", { area: "pending" });
      if (error) throw error;
      return data as { employee: string; name: string; title: string; kind: string }[];
    },
  });
  if (inbox.isError) return <p role="alert">{t("records.unavailable")}</p>;
  if (!inbox.data?.length) return null;
  return (
    <details className={panel}>
      <summary className="cursor-pointer font-semibold">
        {t("records.pending")} ({inbox.data.length})
      </summary>
      {inbox.data.map((x, i) => (
        <Link
          key={i}
          className="block underline"
          to="/employes/$employeeId"
          params={{ employeeId: x.employee }}
          search={{ onglet: "contrats" }}
          hash={x.kind}
        >
          {x.name} · {x.title}
        </Link>
      ))}
    </details>
  );
}
function RequestBoard({ focus }: { focus: string | null }) {
  const navigate = useNavigate();
  const { lang } = useI18n();
  const { session } = useAuth();
  const l = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const [page, go] = useState(0);

  const [notice, show] = useState("");
  const qc = useQueryClient();
  useEffect(() => {
    function refresh(e: Event) {
      const key = (e as CustomEvent<string>).detail;
      if (["travel", "extra", "daily"].includes(key))
        void qc.invalidateQueries({ queryKey: [key === "daily" ? "daily" : "requests"] });
    }
    window.addEventListener("request-draft-saved", refresh);
    return () => window.removeEventListener("request-draft-saved", refresh);
  }, [qc]);
  const query = useQuery({
    queryKey: ["requests", session?.user.id, page, focus],
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("fr_requests", {
        op: "list",
        body: { page, focus },
      });
      if (error) throw error;
      return data as unknown as Board;
    },
  });
  const mutation = useMutation({
    mutationFn: async ({ op, body }: { op: string; body: Json }) => {
      const { error } = await supabase.rpc("fr_requests", { op, body });
      if (error) throw error;
    },
    onSuccess: async (_, args) => {
      if (args.op === "create") go(0);
      await qc.invalidateQueries({ queryKey: ["requests"] });
      show(l("Action enregistrée", "Saved"));
    },
    onError: (e) =>
      show(
        e.message === "NO_MANAGER"
          ? l(
              "Aucun manager actif associé. Contactez les RH.",
              "No active manager assigned. Contact HR.",
            )
          : l(
              "Action refusée. Vérifiez les champs, le rattachement hiérarchique, les quotas et l’étape en cours.",
              "Action refused. Check fields, reporting line, quotas and current stage.",
            ),
      ),
  });
  const b = query.data;
  // Les bases antérieures au script 33 peuvent encore renvoyer les anciens dossiers.
  const rows = b?.rows.filter((row) => row.kind !== "daily") ?? [];
  const visible = !!focus && rows.some((row) => row.id === focus);
  useEffect(() => {
    if (focus && visible) document.getElementById(focus)?.scrollIntoView({ block: "center" });
  }, [focus, visible]);
  if (!b)
    return (
      <>
        <p>{query.isError ? l("Chargement impossible", "Could not load requests") : "…"}</p>
        {query.isError && <DailyRequests />}
      </>
    );
  const labels: Record<string, string> = {
    travel: l("Voyage", "Travel"),
    extra: l("Heures supplémentaires", "Overtime"),
    manager: l("Validation manager", "Manager review"),
    hr: l("Validation RH", "HR review"),
    dispatch: l("À envoyer", "Ready for invitation"),
    quotes: l("Consultation", "Collecting quotes"),
    awarded: l("Achat à transmettre", "Ready to order"),
    ordered: l("Achat demandé", "Purchase requested"),
    approved: l("Approuvée", "Approved"),
    returned: l("À corriger ou annuler", "Revise or cancel"),
    resubmit: l("Nouvelle soumission", "Resubmitted"),
    cancelled: l("Annulée", "Cancelled"),
    cancel: l("Annulation", "Cancellation"),
    passports: l("Consultation des passeports", "Passports viewed"),
    rejected: l("Refusée", "Rejected"),
    issued: l("Billet émis", "Ticket issued"),
    create: l("Soumission", "Submitted"),
    approve: l("Approbation", "Approval"),
    reject: l("Refus", "Rejected"),
    invite: l("Consultation des agences", "Invite agencies"),
    open: l("Connexion agence", "Agency sign-in"),
    quote: l("Offre reçue", "Quote received"),
    award: l("Choix de la direction", "Management selection"),
    order: l("Transmettre la demande d’achat", "Send purchase request"),
    sent: l("Courriel transmis", "Email sent"),
    failed: l("Échec du courriel", "Email failed"),
    renew: l("Renvoyer le lien", "Resend link"),
  };
  function travelSaved() {
    go(0);
    void qc.invalidateQueries({ queryKey: ["requests"] });
    show(l("Demande envoyée au supérieur hiérarchique.", "Sent to your manager."));
  }
  async function viewPassports(r: Item) {
    const { data, error } = await supabase.rpc("fr_requests", {
      op: "passports",
      body: { id: r.id },
    });
    if (error || !Array.isArray(data)) {
      show(l("Consultation impossible.", "Cannot view passports."));
      return;
    }
    window.alert(
      data.map((n, i) => r.details.beneficiaries?.[i]?.name + " · " + String(n)).join("\n"),
    );
    void qc.invalidateQueries({ queryKey: ["requests"] });
  }
  function submit(op: string, id = "") {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const f = new FormData(form);
      const fields: Record<string, Json> = {};
      f.forEach((v, k) => (fields[k] = String(v)));
      const body =
        op === "create"
          ? { kind: "extra", details: { ...fields, team: f.getAll("team").map(String) } }
          : {
              ...fields,
              id: id || String(f.get("id") || ""),
              agencies: f.getAll("agencies").map(String),
            };
      show("");
      mutation.mutate({ op, body }, { onSuccess: () => form.reset() });
    };
  }
  const input = (name: string, title: string, type = "text", required = true) => (
    <label>
      {title}
      <input
        className={field}
        defaultValue={
          name === "start" || name === "reason" || name === "comment"
            ? b.drafts?.extra?.[name]
            : undefined
        }
        type={type}
        name={name}
        required={required}
        min={type === "number" ? 1 : undefined}
        maxLength={500}
      />
    </label>
  );
  const button = (title: string) => (
    <Button type="submit" disabled={mutation.isPending}>
      {title}
    </Button>
  );
  const checks = (name: string, people: Person[]) => (
    <fieldset className="max-h-56 overflow-auto">
      {people.map((p) => (
        <label key={p.id} className="block py-1">
          <input
            type="checkbox"
            defaultChecked={name === "team" && b.drafts?.extra?.team?.includes(p.id)}
            name={name}
            value={p.id}
          />{" "}
          {p.name}
        </label>
      ))}
    </fieldset>
  );
  return (
    <div className="space-y-5">
      {b.admin && <ContractInbox />}
      {notice && (
        <button
          role="status"
          onClick={() => show("")}
          className="sticky top-16 z-10 rounded border bg-background p-3 shadow"
        >
          {notice} ×
        </button>
      )}
      <DailyRequests
        compose={(daily) => (
          <NewRequest
            daily={daily}
            travel={
              <TravelForm
                draft={b.drafts?.travel}
                email={session?.user.email ?? ""}
                onSaved={travelSaved}
              />
            }
            extra={
              b.manager && (
                <form onSubmit={submit("create")} className="space-y-5">
                  <h3>{l("Heures supplémentaires", "Overtime")}</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {input("start", l("Date de début", "Start date"), "date")}
                    <label>
                      {l("Heures par personne", "Hours per person")}
                      <input
                        className={field}
                        name="hours"
                        defaultValue={b.drafts?.extra?.hours}
                        type="number"
                        min=".25"
                        max="24"
                        step=".25"
                        required
                      />
                    </label>
                  </div>
                  <div className="space-y-3 border-t pt-5">
                    <h3>{l("Équipe", "Team")}</h3>
                    {b.team.length ? (
                      checks("team", b.team)
                    ) : (
                      <p className="text-muted-foreground">
                        {l("Aucun collaborateur disponible.", "No team members available.")}
                      </p>
                    )}
                  </div>
                  <div className="space-y-4 border-t pt-5">
                    <h3>{l("Détails", "Details")}</h3>
                    <div>{input("reason", l("Travaux et motif", "Work and reason"))}</div>
                    <label className="block">
                      {l("Commentaires (facultatif)", "Comments (optional)")}
                      <textarea
                        className={field}
                        name="comment"
                        maxLength={500}
                        defaultValue={b.drafts?.extra?.comment}
                      />
                    </label>
                  </div>
                  <DraftTools kind="extra" existing={!!b.drafts?.extra}>
                    <Button disabled={mutation.isPending || !b.team.length}>
                      {l("Soumettre la demande", "Submit request")}
                    </Button>
                  </DraftTools>
                </form>
              )
            }
          />
        )}
      />
      <section className="space-y-4" aria-labelledby="trips-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="trips-title" className="text-lg font-semibold">
            {l("Voyages et heures supplémentaires", "Travel and overtime")}
          </h2>
          {focus && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigate({ to: "/demandes", hash: "", replace: true });
              }}
            >
              {l("Toutes les demandes", "All requests")}
            </Button>
          )}
        </div>
        {rows.length === 0 && (
          <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            {l("Aucune demande sur cette page", "No requests on this page")}
          </p>
        )}
        {rows.map((r) => {
          const d = r.details,
            own = b.me === r.owner;
          const review =
            !own &&
            ((r.stage === "hr" && b.hr) || (r.stage === "manager" && r.supervisor === b.me));
          const award =
            !own &&
            b.director &&
            r.stage === "quotes" &&
            r.quotes.filter((q) => q.amount).length >= b.min;
          const controls = (
            <>
              <RequestFiles
                kind={r.kind}
                id={r.id}
                edit={own && ["returned", "rejected"].includes(r.stage)}
              />
              {own &&
                ((r.kind === "travel" &&
                  ["manager", "dispatch", "quotes", "awarded", "ordered"].includes(r.stage)) ||
                  (r.kind === "extra" && ["hr", "approved"].includes(r.stage))) && (
                  <Button
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() => {
                      const note = window
                        .prompt(
                          l(
                            "Motif obligatoire de l’annulation. Si une agence a déjà été contactée, prévenez-la séparément.",
                            "Cancellation reason required. Notify contacted agencies separately.",
                          ),
                        )
                        ?.trim();
                      if (note)
                        mutation.mutate({
                          op: "cancel",
                          body: { id: r.id, version: d.version ?? 1, note },
                        });
                    }}
                  >
                    {l("Annuler la demande", "Cancel request")}
                  </Button>
                )}
              {r.kind === "travel" && own && ["returned", "rejected"].includes(r.stage) && (
                <>
                  <p className="border-l-2 border-primary pl-3">
                    {l("Motif du retour", "Reason for return")} ·{" "}
                    {r.history.filter((h) => h.action === "reject").at(-1)?.note}
                  </p>
                  <details className={panel}>
                    <summary className="cursor-pointer font-medium">
                      {l("Modifier la demande", "Edit request")}
                    </summary>
                    <TravelForm
                      key={d.version ?? 1}
                      email={r.email}
                      request={r}
                      onSaved={travelSaved}
                    />
                  </details>
                  <Button
                    variant="outline"
                    disabled={mutation.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          l(
                            "Annuler définitivement cette demande ?",
                            "Permanently cancel this request?",
                          ),
                        )
                      )
                        mutation.mutate({
                          op: "cancel",
                          body: { id: r.id, version: d.version ?? 1 },
                        });
                    }}
                  >
                    {l("Annuler la demande", "Cancel request")}
                  </Button>
                </>
              )}
              {r.kind === "travel" &&
                b.handler &&
                !own &&
                d.beneficiaries &&
                ["dispatch", "quotes", "awarded", "ordered"].includes(r.stage) && (
                  <Button variant="outline" onClick={() => void viewPassports(r)}>
                    {l("Consulter les passeports", "View passports")}
                  </Button>
                )}
              {b.handler && !own && r.stage === "dispatch" && (
                <form onSubmit={submit("invite", r.id)} className="space-y-2">
                  <p>
                    {b.min} – {b.max} {l("agences", "agencies")}
                  </p>
                  {checks("agencies", b.agencies)}
                  {input("note", l("Observations P&C", "P&C observations"), "text", false)}
                  {button(labels["invite"]!)}
                </form>
              )}
              {!!r.quotes.length && (
                <form onSubmit={submit("award", r.id)} className="space-y-3">
                  {r.quotes.map((q) => (
                    <label key={q.id} className="block rounded border p-3">
                      {award && q.amount && (
                        <input type="radio" name="quote" required value={q.id} />
                      )}{" "}
                      <strong>
                        {q.name} · {formatFCFA(q.amount)}
                      </strong>
                      {r.winner === q.id && " ✓"} ·{" "}
                      {q.sent
                        ? formatDateTime(q.sent)
                        : q.attempts
                          ? l("Envoi à vérifier", "Check delivery")
                          : l("En attente", "Queued")}
                      <p className="whitespace-pre-wrap">{q.terms}</p>
                    </label>
                  ))}
                  {award && (
                    <>
                      {input("note", l("Justification du choix", "Selection rationale"))}
                      {button(labels["award"]!)}
                    </>
                  )}
                </form>
              )}
              {!own &&
                b.handler &&
                r.quotes
                  .filter(
                    (q) =>
                      (r.stage === "quotes" && !q.amount) ||
                      (r.stage === "ordered" && q.id === r.winner),
                  )
                  .map((q) => (
                    <form key={q.id} onSubmit={submit("renew", r.id)}>
                      <input type="hidden" name="quote" value={q.id} />
                      {button(labels["renew"] + " · " + q.name)}
                    </form>
                  ))}
              {!own && b.handler && r.stage === "awarded" && (
                <form onSubmit={submit("order", r.id)}>{button(labels["order"]!)}</form>
              )}
            </>
          );
          if (r.kind === "travel")
            return (
              <TravelCard
                key={r.id}
                trip={r}
                focused={focus === r.id}
                labels={labels}
                fr={lang === "fr"}
                review={review}
                pending={mutation.isPending}
                onDecision={(op, note) =>
                  mutation.mutate({ op, body: { id: r.id, version: d.version ?? 1, note } })
                }
              >
                {controls}
              </TravelCard>
            );
          return (
            <details open={focus === r.id} key={r.id} id={r.id} className={panel}>
              <summary className="cursor-pointer">
                <strong>
                  {labels[r.kind]} · {r.name}
                </strong>
                <span className="ml-3 rounded-full bg-muted px-3 py-1 text-xs font-medium">
                  {labels[r.stage]}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {formatDate(r.date)} · #{r.id.slice(0, 8)}
                </span>
              </summary>
              <dl className="grid gap-3 rounded-lg bg-muted/50 p-4 sm:grid-cols-2">
                {[
                  [
                    l("Période", "Period"),
                    formatDate(d.start) + (d.end ? " → " + formatDate(d.end) : ""),
                  ],
                  [l("Motif", "Reason"), d.reason],
                  [l("Équipe", "Team"), d.names],
                  [l("Heures par personne", "Hours per person"), d.hours && d.hours + " h"],
                  [l("Commentaire", "Comment"), d.comment],
                ].map(
                  ([term, value]) =>
                    !!value && (
                      <div key={String(term)}>
                        <dt className="text-xs text-muted-foreground">{term}</dt>
                        <dd className="font-medium">{value}</dd>
                      </div>
                    ),
                )}
              </dl>
              {controls}
              {review && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {["approve", "reject"].map((op) => (
                    <form key={op} onSubmit={submit(op, r.id)} className="space-y-2">
                      {input("note", l("Commentaire", "Comment"), "text", op === "reject")}
                      {button(labels[op]!)}
                    </form>
                  ))}
                </div>
              )}
              <details>
                <summary className="cursor-pointer font-semibold">
                  {l("Historique", "History")} ({r.history.length})
                </summary>
                {r.history.map((h, i) => (
                  <p key={i} className="border-l-2 pl-3">
                    {formatDateTime(h.at)} · {h.actor} · {labels[h.action]} {h.note}
                  </p>
                ))}
              </details>
            </details>
          );
        })}
        <nav
          className={
            page || b.rows.length >= 30 ? "flex items-center justify-center gap-4" : "hidden"
          }
          aria-label={l("Pagination", "Pagination")}
        >
          <Button
            variant="outline"
            aria-label={l("Page précédente", "Previous page")}
            disabled={!page}
            onClick={() => go(page - 1)}
          >
            ←
          </Button>
          {page + 1}
          <Button
            variant="outline"
            aria-label={l("Page suivante", "Next page")}
            disabled={b.rows.length < 30}
            onClick={() => go(page + 1)}
          >
            →
          </Button>
        </nav>
      </section>
      {b.admin && (
        <details className={panel}>
          <summary className="cursor-pointer font-semibold">
            {l("Équipe voyages et agences", "Travel desk and agencies")}
          </summary>
          <p className="text-muted-foreground">
            {l(
              "Un titulaire ou un intérimaire actif peut traiter les voyages approuvés. La réserve reste inactive.",
              "Regular and acting handlers can process approved trips. Standby is inactive.",
            )}
          </p>
          {b.staff
            .filter((p) => p.enabled != null)
            .map((p) => (
              <p key={p.id}>
                {p.name} ·{" "}
                {p.deputy
                  ? p.enabled
                    ? l("Intérim actif", "Acting")
                    : l("Réserve", "Standby")
                  : l("Titulaire", "Regular")}
              </p>
            ))}
          <form className="flex flex-wrap gap-2" onSubmit={submit("staff")}>
            <select name="id" required className="max-w-full border bg-background">
              {b.staff.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select name="mode" className="border bg-background">
              {["regular", "reserve", "acting", "remove"].map((x, i) => (
                <option key={x} value={x}>
                  {lang === "fr" ? ["Titulaire", "Réserve", "Intérim actif", "Retirer"][i] : x}
                </option>
              ))}
            </select>
            {button(l("Appliquer", "Apply"))}
          </form>
          {b.agencies.map((a) => (
            <form key={a.id} onSubmit={submit("disable", a.id)}>
              {a.name} · {a.email} {button(l("Désactiver", "Disable"))}
            </form>
          ))}
          <form className="flex flex-wrap items-end gap-3" onSubmit={submit("agency")}>
            {input("name", l("Agence", "Agency"))}
            {input("email", "Email", "email")}
            {button(l("Ajouter / réactiver", "Add / reactivate"))}
          </form>
        </details>
      )}
    </div>
  );
}
