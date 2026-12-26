import { workLabels } from "@/lib/work-labels";
import { DraftTools, RequestFiles } from "./request-tools";
import { DailyConfig, Execution, type WorkBoard, type WorkItem } from "./work-order";
import { Fragment, useState, type ReactNode } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";

type Details = {
  job: string;
  department: string;
  department_id: string | null;
  quantity: number;
  starts: string;
  ends: string;
  shift: string;
  hod: string;
  coo: string;
  names: string[];
};
type Item = Details &
  WorkItem & {
    id: string;
    rev: number;
    created: string;
    requester: string;
    events: {
      rev: number;
      name: string;
      action: "submit" | "return" | "approve";
      note: string;
      happened: string;
      snapshot: Details & { stage?: string };
    }[];
  };
type Board = WorkBoard & {
  draft?: Record<string, string>;
  me: string;
  name: string;
  create: boolean;
  departments: { id: string; name: string; parent: string | null }[];
  people: { id: string | null; name: string; unit: string | null; number: string }[];
  items: Item[];
};
const field = "mt-1 block w-full min-w-0 rounded-md border bg-background px-3 py-2";

export function DailyRequests({
  focus,
  compose,
}: { focus?: string; compose?: (daily: ReactNode) => ReactNode } = {}) {
  const cache = useQueryClient();
  const { session } = useAuth();
  const { lang } = useI18n();
  const l = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const [mode, setMode] = useState<"all" | "todo" | "mine">("all");
  const [revision, reset] = useState(0);
  const [adding, add] = useState(false);
  const q = useQuery({
    queryKey: ["daily", session?.user.id],
    enabled: !!session,
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("daily_requests", { op: "list" });
      if (error) throw error;
      return data as unknown as Board;
    },
  });
  const save = useMutation({
    mutationFn: async ({ op, body }: { op: string; body: Record<string, string | number> }) => {
      const { error } = await supabase.rpc("daily_requests", { op, body });
      if (error) throw error;
    },
    onSuccess: async (_, v) => {
      if (!v.body["id"]) {
        add(false);
        await q.refetch();
        reset((n) => n + 1);
        await cache.invalidateQueries({ queryKey: ["notifications"] });
        return;
      }
      await Promise.all([q.refetch(), cache.invalidateQueries({ queryKey: ["notifications"] })]);
    },
    onError: () => q.refetch(),
  });
  const b = q.data;
  if (q.isError && !b)
    return (
      <>
        {compose?.(null)}
        <p role="alert">
          {l("Demandes de journaliers indisponibles.", "Daily worker requests unavailable.")}{" "}
          <button onClick={() => q.refetch()}>{l("Réessayer", "Retry")}</button>
        </p>
      </>
    );
  if (!b || (!focus && !b.admin && !b.focal && !b.create && !b.items.length))
    return <>{compose?.(null)}</>;
  const todo = (d: Item) =>
    d.stage === "hod" || d.stage === "coo"
      ? d[d.stage] === b.me
      : d.stage === "returned"
        ? d.requester === b.me
        : d.stage === "running"
          ? d.requester === b.me || !!b.focal
          : !!b.focal && ["approved", "confirmed", "cancel_pending"].includes(d.stage);
  const labels = workLabels(lang === "fr");
  const list = b.items
    .filter((d) =>
      focus ? d.id === focus : mode === "all" || (mode === "mine" ? d.requester === b.me : todo(d)),
    )
    .sort((x, y) => Number(todo(y)) - Number(todo(x)));
  const steps = [
    l("Demandeur", "Requester"),
    l("Chef du département (HOD)", "Department head (HOD)"),
    l("Chef des opérations (COO)", "Operations chief (COO)"),
    l("Approuvée", "Approved"),
  ];
  const shifts = [l("Matin", "Morning"), l("Soir", "Evening")];
  const actions = {
    submit: l("Soumission", "Submitted"),
    approve: l("Validation", "Approved"),
    return: l("Retour pour correction", "Returned for changes"),
  };
  function summary(d: Details) {
    return (
      <p className="text-muted-foreground">
        {d.department} · {d.quantity} × {d.job} · {formatDate(d.starts)} – {formatDate(d.ends)} ·{" "}
        {shifts[Number(d.shift === "evening")]}
      </p>
    );
  }
  function form(d?: Item) {
    return (
      <RequestForm
        key={d?.rev ?? "new" + revision}
        d={d}
        b={b!}
        steps={steps}
        shifts={shifts}
        save={save}
      />
    );
  }
  return (
    <>
      {compose?.(b.create ? form() : null)}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
            {l("Demandes de journaliers", "Daily worker requests")}
          </h2>
          {!compose && !focus && b.create && (
            <Button
              className="h-11 rounded-lg px-5 font-semibold"
              onClick={() => {
                if (adding) void q.refetch();
                add(!adding);
              }}
            >
              {adding ? l("Fermer", "Close") : l("+ Nouvelle demande", "+ New request")}
            </Button>
          )}
        </div>
        {b.admin && !focus && <DailyConfig board={b} refresh={() => void q.refetch()} />}
        {save.isError && (
          <p role="alert" className="text-destructive">
            {l(
              "Action refusée. Vérifiez les dates, les responsables et l’étape en cours.",
              "Action failed. Check dates, approvers and current stage.",
            )}
          </p>
        )}
        {!compose && !adding && b.draft && !focus && (
          <Button variant="outline" onClick={() => add(true)}>
            {l("Reprendre le brouillon", "Resume draft")}
          </Button>
        )}
        {adding && form()}
        {!focus && (
          <div className="flex flex-wrap gap-2">
            {(["all", "todo", "mine"] as const).map((k, i) => (
              <Button
                key={k}
                className="h-10 rounded-full px-3 text-xs sm:h-11 sm:px-5 sm:text-sm"
                variant={mode === k ? "default" : "outline"}
                aria-pressed={mode === k}
                onClick={() => setMode(k)}
              >
                {
                  [
                    l("Toutes", "All"),
                    l("À traiter", "Pending") + " (" + b.items.filter(todo).length + ")",
                    l("Mes demandes", "My requests"),
                  ][i]
                }
              </Button>
            ))}
          </div>
        )}
        {!list.length && (
          <p>
            {focus
              ? l("Demande introuvable ou accès retiré.", "Request not found or access revoked.")
              : l("Aucune demande dans cette vue.", "No requests in this view.")}
          </p>
        )}
        {list.map((d) => {
          const n = ["returned", "hod", "coo", "approved"].indexOf(d.stage);
          const cancelled = d.stage === "cancelled";
          const previous = cancelled ? d.events.at(-2)?.snapshot?.stage : undefined;
          const current = cancelled
            ? previous === "hod"
              ? 1
              : previous === "coo"
                ? 2
                : previous === "returned"
                  ? 0
                  : 3
            : n < 0
              ? 3
              : n;
          const badge =
            cancelled || n === 0
              ? "bg-destructive/10 text-destructive"
              : n === 1 || n === 2 || d.stage === "cancel_pending" || d.stage === "sending"
                ? "bg-warning/20 text-warning-foreground"
                : "bg-success/15 text-success";
          const period =
            d.starts === d.ends
              ? formatDate(d.starts)
              : l("Du ", "From ") +
                (d.starts?.slice(0, 4) === d.ends?.slice(0, 4)
                  ? formatDate(d.starts).slice(0, 5)
                  : formatDate(d.starts)) +
                l(" au ", " to ") +
                formatDate(d.ends);
          return (
            <article
              key={d.id}
              className="space-y-4 rounded-2xl border bg-card p-4 text-card-foreground shadow-sm [overflow-wrap:anywhere] sm:px-6 sm:py-5"
            >
              <header className="flex flex-col-reverse items-start justify-between gap-2 sm:flex-row sm:gap-4">
                <div className="min-w-0 space-y-1">
                  <h3 className="text-lg leading-snug font-bold">
                    {d.quantity} {d.job} · {d.department}
                  </h3>
                  <p className="font-medium">
                    {period} · {shifts[Number(d.shift === "evening")]}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {l("Demandée le", "Requested on")} {formatDate(d.created)} {l("par", "by")}{" "}
                    {d.names[0]}
                  </p>
                </div>
                <span
                  className={"shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold " + badge}
                >
                  {[
                    l("À corriger", "Changes needed"),
                    l("En attente du HOD", "Awaiting HOD"),
                    l("En attente du COO", "Awaiting COO"),
                    steps[3],
                  ][n] ?? labels[d.stage]}
                </span>
              </header>
              <ol
                aria-label={l("Circuit de validation", "Approval process")}
                className="grid gap-2 sm:grid-cols-3"
              >
                {[
                  l("Demande", "Request"),
                  l("Chef du département", "Department head"),
                  l("Chef des opérations", "Operations chief"),
                ].map((label, i) => {
                  const done = i < current;
                  const active = i === current && !cancelled;
                  const tone = done
                    ? "border-success"
                    : active
                      ? i === 0
                        ? "border-primary"
                        : "border-warning"
                      : "border-border";
                  const text = done
                    ? l("Validé", "Approved")
                    : cancelled
                      ? l("Annulé", "Cancelled")
                      : active
                        ? i === 0
                          ? l("À corriger", "Changes needed")
                          : l("En cours", "In progress")
                        : l("À venir", "Upcoming");
                  return (
                    <li
                      key={i}
                      aria-current={active ? "step" : undefined}
                      className={
                        "min-w-0 border-l-4 py-1 pl-3 sm:border-t-4 sm:border-l-0 sm:pt-2 sm:pb-0 sm:pl-0 " +
                        tone
                      }
                    >
                      <p
                        className={
                          "mb-0.5 text-xs font-semibold " +
                          (done
                            ? "text-success"
                            : active
                              ? i === 0
                                ? "text-primary"
                                : "text-warning-foreground"
                              : "text-muted-foreground")
                        }
                      >
                        {text}
                      </p>
                      <p className="font-medium">{label}</p>
                      <p className="text-sm text-muted-foreground">{d.names[i]}</p>
                    </li>
                  );
                })}
              </ol>
              {n === 0 && (
                <p className="break-words border-l-2 border-primary pl-3">
                  {d.events.at(-1)?.note}
                </p>
              )}
              <div className="flex flex-wrap items-start gap-x-6 gap-y-3 border-t pt-3 text-sm [&>details]:min-w-0 [&>details]:open:w-full [&>details>summary]:cursor-pointer [&>details>summary]:hover:text-primary">
                <details>
                  <summary className="cursor-pointer">
                    {l("Historique", "History")} ({d.events.length})
                  </summary>
                  {d.events.map((e) => (
                    <div key={e.rev} className="mt-2 border-l pl-3">
                      <strong>
                        {formatDateTime(e.happened)} · {e.name} ·{" "}
                        {actions[e.action] ?? labels[e.action]}
                      </strong>
                      <p className="whitespace-pre-wrap break-words">{e.note}</p>
                      {e.action === "submit" && (
                        <>
                          {summary(e.snapshot)}
                          <p>{e.snapshot.names.join(" → ")}</p>
                        </>
                      )}
                    </div>
                  ))}
                </details>
                <RequestFiles
                  compact
                  kind="daily"
                  id={d.id}
                  edit={
                    (d.requester === b.me && n === 0) ||
                    (!!b.focal && ["approved", "running", "confirmed"].includes(d.stage))
                  }
                />
              </div>
              <Execution
                board={b}
                d={d}
                pending={save.isPending}
                act={(op, fields) => save.mutate({ op, body: { id: d.id, rev: d.rev, ...fields } })}
              />
              {n >= 0 && n < 3 && todo(d) && (n !== 0 || b.create) && form(d)}
            </article>
          );
        })}
      </section>
    </>
  );
}

function RequestForm({
  d,
  b,
  steps,
  shifts,
  save,
}: {
  d: Item | undefined;
  b: Board;
  steps: string[];
  shifts: string[];
  save: {
    isPending: boolean;
    mutate: (value: { op: string; body: Record<string, string | number> }) => void;
  };
}) {
  const { lang } = useI18n();
  const l = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const draft = d ? undefined : b.draft;
  const [dates, setDates] = useState({
    starts: d?.starts ?? draft?.["starts"] ?? "",
    ends: d?.ends ?? draft?.["ends"] ?? "",
  });
  const [selected, setSelected] = useState(() => ({
    hod: draft?.["hod"] ?? b.people.find((p) => p.id === d?.hod)?.number ?? "",
    coo: draft?.["coo"] ?? b.people.find((p) => p.id === d?.coo)?.number ?? "",
  }));
  const hod = b.people.find((p) => p.number === selected.hod);
  const coo = b.people.find((p) => p.number === selected.coo);
  const invalidDates = !!dates.starts && !!dates.ends && dates.ends < dates.starts;
  const duplicate = !!hod && hod === coo;
  const blocked = invalidDates || duplicate || !hod?.id || !coo?.id;

  function decide(button: HTMLButtonElement, op: "return" | "approve") {
    if (!d) return;
    const note = button.form!.querySelector("textarea")!;
    if (op === "return" && !note.value.trim()) {
      note.setCustomValidity(l("Indiquez le motif du retour.", "Explain the return."));
      note.reportValidity();
      return;
    }
    save.mutate({ op, body: { id: d.id, rev: d.rev, note: note.value.trim() } });
  }
  const edit = !d || d.stage === "returned";
  return (
    <form
      key={d?.rev || "new"}
      className={d ? "space-y-3 rounded-lg bg-muted/40 p-4" : "space-y-4"}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (!edit || blocked || !hod?.id || !coo?.id) return;
        data.set("hod", hod.id);
        data.set("coo", coo.id);
        const body: Record<string, string | number> = {};
        data.forEach((v, k) => (body[k] = String(v).trim()));
        if (d) {
          body["id"] = d.id;
          body["rev"] = d.rev;
        }
        save.mutate({ op: "submit", body });
      }}
    >
      {edit && (
        <>
          {d && (
            <p>
              {steps[0]} · {b.name} · {formatDate(d?.created || new Date())}
            </p>
          )}
          <h3 className="font-semibold">{l("Besoin", "Staffing needs")}</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            {(["job", "department", "quantity", "starts", "ends"] as const).map((key, i) => (
              <Fragment key={key}>
                {key === "starts" && (
                  <h3 className="mt-1 border-t pt-5 font-semibold sm:col-span-3">
                    {l("Période", "Period")}
                  </h3>
                )}
                <label className="min-w-0">
                  {
                    [
                      l("Poste du journalier", "Job"),
                      l("Département", "Department"),
                      l("Nombre de journaliers", "Workers"),
                      l("Date de début", "Start date"),
                      l("Date de fin", "End date"),
                    ][i]
                  }
                  {key === "department" ? (
                    <select
                      name="department_id"
                      required
                      className={field}
                      defaultValue={d?.department_id || draft?.["department_id"] || ""}
                    >
                      <option value="">
                        {b.departments.length
                          ? l("Choisir un département", "Select department")
                          : l("Aucun département actif", "No active departments")}
                      </option>
                      {b.departments.map((u) => (
                        <option value={u.id} key={u.id}>
                          {u.name}
                          {u.parent ? " · " + u.parent : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className={field}
                      required
                      name={key}
                      placeholder={
                        key === "job"
                          ? l("Ex. : balayeur", "E.g. cleaner")
                          : key === "quantity"
                            ? l("Ex. : 10", "E.g. 10")
                            : undefined
                      }
                      type={i < 2 ? "text" : i === 2 ? "number" : "date"}
                      min={i === 2 ? 1 : key === "ends" ? dates.starts : undefined}
                      maxLength={160}
                      {...(key === "starts" || key === "ends"
                        ? {
                            value: dates[key],
                            onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                              setDates({ ...dates, [key]: e.currentTarget.value }),
                            "aria-invalid": key === "ends" && invalidDates,
                          }
                        : { defaultValue: d?.[key] ?? draft?.[key] })}
                    />
                  )}
                </label>
              </Fragment>
            ))}
            <label>
              Shift
              <select className={field} name="shift" defaultValue={d?.shift ?? draft?.["shift"]}>
                <option value="morning">{shifts[0]}</option>
                <option value="evening">{shifts[1]}</option>
              </select>
            </label>
          </div>
          {invalidDates && (
            <p role="alert" className="text-destructive">
              {l(
                "La date de fin doit être supérieure ou égale à la date de début.",
                "The end date must be on or after the start date.",
              )}
            </p>
          )}
          <h3 className="border-t pt-5 font-semibold">
            {l("Circuit de validation", "Approval process")}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["hod", "coo"] as const).map((key, i) => (
              <label key={key}>
                {steps[i + 1]}
                <select
                  className={field}
                  required
                  name={key}
                  value={selected[key]}
                  onChange={(e) => setSelected({ ...selected, [key]: e.currentTarget.value })}
                >
                  <option value="">
                    {b.people.length
                      ? l("Choisir un responsable", "Select approver")
                      : l("Aucun responsable éligible", "No eligible approvers")}
                  </option>
                  {b.people.map((p) => (
                    <option key={p.number} value={p.number}>
                      {p.name} ({p.number}){p.unit ? " · " + p.unit : ""}
                      {!p.id ? l(" — Sans compte actif", " — No active account") : ""}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {duplicate && (
            <p role="alert" className="text-destructive">
              {l("Choisissez deux responsables distincts.", "Choose two different approvers.")}
            </p>
          )}
          {(b.people.filter((p) => p.id).length < 2 || [hod, coo].some((p) => p && !p.id)) && (
            <p role="status" className="rounded-lg bg-warning/20 p-4 text-warning-foreground">
              {l(
                "Envoi bloqué. Le HOD et le COO doivent chacun avoir un compte actif lié à leur fiche. Choisissez deux responsables avec un compte actif ou demandez à l’administrateur IT de vérifier les comptes.",
                "Submission blocked. Both approvers need active linked accounts. Choose two eligible approvers or contact IT.",
              )}
            </p>
          )}
        </>
      )}
      {edit && <h3 className="border-t pt-5 font-semibold">{l("Détails", "Details")}</h3>}
      <label className="block">
        {edit
          ? l("Commentaires (facultatif)", "Comments (optional)")
          : l("Commentaire obligatoire en cas de retour", "Comment required for returns")}
        <textarea
          className={field}
          name="note"
          defaultValue={draft?.["note"]}
          maxLength={2000}
          onChange={(e) => e.target.setCustomValidity("")}
        />
      </label>
      {!d ? (
        <DraftTools kind="daily" existing={!!draft}>
          <Button disabled={save.isPending || blocked}>
            {l("Soumettre au HOD", "Submit to HOD")}
          </Button>
        </DraftTools>
      ) : (
        <div className="flex flex-wrap gap-2">
          {edit ? (
            <Button disabled={save.isPending || blocked}>
              {l("Renvoyer au HOD", "Resubmit to HOD")}
            </Button>
          ) : (
            <>
              <Button
                disabled={save.isPending}
                type="button"
                onClick={(e) => decide(e.currentTarget, "approve")}
              >
                {d.stage === "hod"
                  ? l("Valider et transmettre au COO", "Approve and forward to COO")
                  : l("Approuver", "Approve")}
              </Button>
              <Button
                disabled={save.isPending}
                type="button"
                onClick={(e) => decide(e.currentTarget, "return")}
                variant="outline"
              >
                {l("Retourner au demandeur", "Return to requester")}
              </Button>
            </>
          )}
        </div>
      )}
    </form>
  );
}
