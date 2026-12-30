import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "./ui/button";
import { DraftTools, RequestFiles } from "./request-tools";
import { formatDate, formatDateTime, formatFCFA } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { downloadTableXlsx } from "@/lib/table-export";
import { printRecord } from "@/hcm/model";
import {
  useOvertime,
  useAction,
  overtime,
  readPunches,
  duration,
  type Board,
  type Line,
  type Ticket,
  type Staff,
  type Punch,
  type Proposal,
} from "@/lib/overtime";
const field = "mt-1 block w-full min-w-0 rounded-lg border bg-background p-2";
const grid = "grid gap-3 sm:grid-cols-2";
const panel = "space-y-4 rounded-xl border bg-card p-4";
function useText() {
  const { lang } = useI18n();
  return (fr: string, en: string) => (lang === "fr" ? fr : en);
}
function fields(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
}
function ErrorMessage() {
  const l = useText();
  return (
    <p role="alert" className="text-destructive">
      {l(
        "Action refusée. Vérifiez vos droits, l’étape, les horaires et les paramètres RH.",
        "Action refused. Check permissions, stage, times and HR settings.",
      )}
    </p>
  );
}
export function OvertimeSettings() {
  const l = useText(),
    q = useOvertime(),
    save = useAction();
  if (!q.data?.admin) return null;
  const c = q.data.config;
  return (
    <form
      className={panel}
      onSubmit={(e) => {
        const v = fields(e);
        const list = (s = "") =>
          s
            .split(/[,;\n]/)
            .map((x) => x.trim())
            .filter(Boolean);
        save.mutate({
          op: "settings",
          body: {
            minutes: Number(v["minutes"] ?? ""),
            shifts: list(v["shifts"] ?? ""),
            holidays: list(v["holidays"] ?? ""),
          },
        });
      }}
    >
      <h3 className="font-semibold">{l("Heures supplémentaires", "Overtime")}</h3>
      <label>
        {l("Durée de référence du forfait en minutes", "Reference duration in minutes")}
        <input
          className={field}
          type="number"
          min="1"
          max="1440"
          name="minutes"
          required
          defaultValue={c.minutes ?? ""}
        />
      </label>
      <div className={grid}>
        <label>
          {l("Shifts, un par ligne", "Shifts, one per line")}
          <textarea className={field} name="shifts" defaultValue={c.shifts.join("\n")} />
        </label>
        <label>
          {l("Jours fériés, une date AAAA-MM-JJ par ligne", "Holidays, one YYYY-MM-DD per line")}
          <textarea className={field} name="holidays" defaultValue={c.holidays.join("\n")} />
        </label>
      </div>
      <Button disabled={save.isPending}>{l("Enregistrer les règles", "Save settings")}</Button>
      {save.isError ? (
        <ErrorMessage />
      ) : (
        save.isSuccess && <p role="status">{l("Règles enregistrées", "Settings saved")}</p>
      )}
    </form>
  );
}
function draftLines(value?: string) {
  try {
    const lines = JSON.parse(value || "[]");
    return Array.isArray(lines)
      ? lines.filter(
          (x) =>
            x &&
            typeof x.id === "string" &&
            typeof x.start === "string" &&
            typeof x.end === "string",
        )
      : [];
  } catch {
    return [];
  }
}
export function OvertimeForm({ board: b, row }: { board: Board; row?: Ticket }) {
  const l = useText(),
    action = useAction(row);
  const [reset, setReset] = useState(0);
  const draft = reset || row ? undefined : b.draft;
  const initial = row ?? draft;
  const [startDate, setStartDate] = useState(initial?.starts ?? "");
  const [dep, setDep] = useState(initial?.department ?? "");
  const [lines, setLines] = useState<Line[]>(() => row?.plan ?? draftLines(draft?.["plan"]));
  const [search, find] = useState("");
  const staff = useQuery({
    queryKey: ["hs-team", b.me, dep],
    enabled: !!dep,
    queryFn: () => overtime<Staff[]>("staff", { department: dep }),
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    const v = fields(e);
    action.mutate(
      {
        op: row ? "resubmit" : "create",
        body: {
          department: dep,
          hod: v["hod"] ?? "",
          starts: v["starts"] ?? "",
          ends: v["ends"] ?? "",
          reason: v["reason"] ?? "",
          shift: v["shift"] ?? "",
          plan: lines.map(({ id, start, end }) => ({ id, start, end })),
        },
      },
      {
        onSuccess: () => {
          setReset((n) => n + 1);
          setLines([]);
          setDep("");
          find("");
        },
      },
    );
  }
  const send = (
    <Button
      disabled={
        !lines.length ||
        action.isPending ||
        lines.some((x) => x.start === x.end || !staff.data?.some((p) => p.id === x.id))
      }
    >
      {l("Soumettre au HOD", "Submit to HOD")}
    </Button>
  );
  return (
    <form key={reset} className="space-y-4" onSubmit={submit}>
      <h3>
        {l("Heures supplémentaires", "Overtime")} · {formatDate(row?.created ?? new Date())}
      </h3>
      <div className={grid}>
        <label>
          {l("Département concerné", "Department")}
          <select
            className={field}
            name="department"
            required
            value={dep}
            onChange={(e) => {
              setDep(e.target.value);
              setLines([]);
              find("");
            }}
          >
            <option value="">{l("Choisir un département", "Choose a department")}</option>
            {b.departments.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l("Responsable (HOD, y compris COO)", "Head of department (including COO)")}
          <select className={field} name="hod" required defaultValue={initial?.hod ?? ""}>
            <option value="">—</option>
            {b.heads.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l("Du", "From")}
          <input
            type="date"
            required
            className={field}
            name="starts"
            onChange={(e) => setStartDate(e.target.value)}
            defaultValue={initial?.starts}
          />
        </label>
        <label>
          {l("Au inclus", "Through")}
          <input
            type="date"
            required
            className={field}
            name="ends"
            min={startDate}
            defaultValue={initial?.ends}
          />
        </label>
        <label>
          {l("Shift (facultatif)", "Shift (optional)")}
          <select name="shift" className={field} defaultValue={initial?.shift ?? ""}>
            <option value="">—</option>
            {b.config.shifts.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          {l("Travaux et motif", "Work and reason")}
          <textarea required name="reason" className={field} defaultValue={initial?.reason} />
        </label>
      </div>
      <h3>
        {l("Bénéficiaires", "Beneficiaries")} ({lines.length})
      </h3>
      <p className="text-muted-foreground">
        {l(
          "Les horaires individuels se répètent chaque jour de la période. Une fin antérieure au début correspond au lendemain.",
          "Individual times repeat daily. Earlier end times indicate overnight work.",
        )}
      </p>
      {dep && (
        <>
          <input
            className={field}
            type="search"
            aria-label={l("Rechercher un salarié", "Find employee")}
            placeholder={l("Nom ou matricule", "Name or employee number")}
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          {staff.isError ? (
            <ErrorMessage />
          ) : staff.isPending ? (
            "…"
          ) : !staff.data.length ? (
            <p>{l("Aucun salarié disponible.", "No employees available.")}</p>
          ) : (
            <div className="max-h-40 overflow-auto">
              {staff.data
                .filter((p) => (p.name + " " + p.code).toLowerCase().includes(search.toLowerCase()))
                .map((p) => (
                  <label className="block p-1" key={p.id}>
                    <input
                      type="checkbox"
                      checked={lines.some((x) => x.id === p.id)}
                      onChange={(e) =>
                        setLines(
                          e.target.checked
                            ? [...lines, { ...p, start: "", end: "" }]
                            : lines.filter((x) => x.id !== p.id),
                        )
                      }
                    />{" "}
                    {p.code} · {p.name}
                  </label>
                ))}
            </div>
          )}
        </>
      )}
      <input
        type="hidden"
        name="plan"
        value={JSON.stringify(lines.map(({ id, start, end }) => ({ id, start, end })))}
      />
      {lines.map((x) => (
        <div key={x.id} className="rounded-lg bg-muted/50 p-3">
          <strong>
            {staff.data?.find((p) => p.id === x.id)?.name ??
              x.name ??
              l("Salarié indisponible", "Employee unavailable")}
          </strong>
          <div className={grid}>
            {(["start", "end"] as const).map((k) => (
              <label key={k}>
                {k === "start" ? l("Début", "Start") : l("Fin", "End")}
                <input
                  required
                  className={field}
                  type="time"
                  value={x[k]}
                  onChange={(e) =>
                    setLines(lines.map((y) => (y.id === x.id ? { ...y, [k]: e.target.value } : y)))
                  }
                />
              </label>
            ))}
          </div>
          {x.start && x.end && <span>{duration(x.start, x.end)} min</span>}
          <Button
            type="button"
            variant="ghost"
            onClick={(e) => {
              setLines(lines.filter((y) => y.id !== x.id));
              e.currentTarget.form?.dispatchEvent(new Event("change"));
            }}
          >
            {l("Retirer", "Remove")}
          </Button>
        </div>
      ))}
      {row ? (
        <>
          <RequestFiles kind="overtime" id={row.id} edit />
          {send}
        </>
      ) : (
        <DraftTools kind="overtime" existing={!!draft}>
          {send}
        </DraftTools>
      )}
      {action.isError ? (
        <ErrorMessage />
      ) : (
        action.isSuccess && (
          <p role="status">{l("Demande transmise au HOD.", "Request sent to HOD.")}</p>
        )
      )}
    </form>
  );
}
function Schedule({ p }: { p: Proposal }) {
  return (
    <div className="space-y-1">
      <p>
        {formatDate(p.starts)} – {formatDate(p.ends)} · {p.shift} {p.reason}
      </p>
      {p.plan.map((x) => (
        <p key={x.id}>
          {x.code} · {x.name} · {x.start} – {x.end} ({duration(x.start, x.end)} min)
        </p>
      ))}
    </div>
  );
}
function Review({ r, b, focus }: { r: Ticket; b: Board; focus?: string | undefined }) {
  const l = useText(),
    act = useAction(r);
  const [punches, set] = useState<Punch[]>([]),
    [error, warn] = useState(false);
  const [rates, rate] = useState<Record<string, number>>({});
  const own = r.owner_id === b.me,
    hod = r.hod === b.me,
    independent = !own && !hod;
  const pay = b.payroll && independent,
    check = b.hr && independent && r.stage === "review",
    approve = hod && r.stage === "hod";
  const importing = pay && r.stage === "approved",
    settle = pay && r.stage === "pay",
    edit = own && r.stage === "returned";
  const ref = "HS-" + r.id.slice(0, 8).toUpperCase();
  const labels: Record<string, string> = {
    hod: l("En attente du HOD", "Pending HOD"),
    approved: l("Accord HOD · Pointage attendu", "Approved · Attendance pending"),
    review: l("Contrôle RH", "HR review"),
    pay: l("Valorisation Paie", "Payroll review"),
    closed: l("Clôturée", "Closed"),
    returned: l("À corriger", "Returned"),
    cancelled: l("Annulée", "Cancelled"),
    create: l("Soumission", "Submitted"),
    resubmit: l("Nouvelle soumission", "Resubmitted"),
    approve: l("Accord HOD", "HOD approval"),
    return: l("Retour", "Returned"),
    cancel: l("Annulation", "Cancelled"),
    import: l("Pointage importé", "Attendance imported"),
    check: l("Contrôle RH terminé", "HR checked"),
    settle: l("Valorisation validée", "Payroll completed"),
    weekend: l("Week-end", "Weekend"),
    weekday: l("Semaine", "Weekday"),
    holiday: l("Férié", "Holiday"),
    absent: l("Absence", "Absent"),
  };
  const actual = r.actual?.rows ?? [];
  const name = (code: string) => r.plan.find((x) => x.code === code)?.name ?? "";
  const print = (
    <Button
      variant="outline"
      type="button"
      onClick={(e) => {
        try {
          printRecord(e.currentTarget.parentElement!);
        } catch {
          warn(true);
        }
      }}
    >
      {l("Imprimer / PDF", "Print / PDF")}
    </Button>
  );
  function decision(op: string, title: string) {
    return (
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => act.mutate({ op, body: fields(e) })}
      >
        <label>
          {l("Motif obligatoire", "Reason required")}
          <input required name="note" className={field} />
        </label>
        <Button variant="outline">{title}</Button>
      </form>
    );
  }
  return (
    <details className={panel} open={focus === r.id || undefined}>
      <summary className="cursor-pointer font-semibold">
        {ref} · {r.unit_name} · {r.requester} · {formatDate(r.starts)} · {labels[r.stage]}
      </summary>
      <fieldset disabled={act.isPending} className="min-w-0 space-y-4">
        <article className="space-y-2">
          <h3 className="font-bold">
            {["approved", "review", "pay", "closed"].includes(r.stage)
              ? l("Bon d’autorisation", "Authorization")
              : l("Demande", "Request")}{" "}
            · {ref}
          </h3>
          <p>
            {r.requester} · {formatDateTime(r.created)} · {r.unit_name} · HOD {r.reviewer}
          </p>
          <Schedule p={r} />
          {["approved", "review", "pay", "closed"].includes(r.stage) && (
            <>
              <p>
                {labels["approve"]} ·{" "}
                {formatDateTime(r.history.filter((x) => x.action === "approve").at(-1)?.at)}
              </p>
              {print}
            </>
          )}
        </article>
        {!edit && <RequestFiles kind="overtime" id={r.id} />}
        {edit && <OvertimeForm board={b} row={r} />}
        {importing && (
          <div className="space-y-3">
            <p>
              {l(
                "Import Paie · Une ligne par personne et jour de départ. Horaires supplémentaires seuls. Pour une absence, saisir ABS dans les deux heures.",
                "Payroll import · One row per employee and start day. Overtime only. Enter ABS twice for absence.",
              )}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                downloadTableXlsx({
                  name: ref,
                  headers: ["Matricule", "Date", "Début", "Fin"],
                  rows: r.plan.flatMap((x) =>
                    Array.from(
                      { length: 1 + (Date.parse(r.ends) - Date.parse(r.starts)) / 86400000 },
                      (_, i) => [
                        x.code,
                        new Date(Date.parse(r.starts) + i * 86400000).toISOString().slice(0, 10),
                        "",
                        "",
                      ],
                    ),
                  ),
                })
              }
            >
              {l("Modèle de pointage Excel", "Attendance template")}
            </Button>
            <input
              type="file"
              className={field}
              aria-label={l("Pointage", "Attendance")}
              accept=".xlsx,.csv"
              onChange={async (e) => {
                set([]);
                warn(false);
                const f = e.target.files?.[0];
                if (f)
                  try {
                    set(await readPunches(f));
                  } catch {
                    warn(true);
                  }
              }}
            />
            {punches.length > 0 && (
              <>
                <div className="max-h-48 overflow-auto">
                  {punches.map((x) => (
                    <p key={x.code + x.date}>
                      {x.code} · {name(x.code)} · {x.date} · {x.start} – {x.end}
                    </p>
                  ))}
                </div>
                <Button onClick={() => act.mutate({ op: "import", body: { rows: punches } })}>
                  {l("Confirmer et transmettre aux RH", "Confirm and send to HR")}
                </Button>
              </>
            )}
          </div>
        )}
        {r.actual && (
          <article className="space-y-3">
            <h3 className="font-semibold">
              {l("État des heures réalisées", "Actual overtime")} · {ref} · {r.unit_name}
            </h3>
            {actual.map((x, i) => (
              <p key={i}>
                {x.code} · {name(x.code)} · {formatDate(x.date)} · {labels[x.kind]} {x.start}{" "}
                {x.end} · {x.minutes} min {r.settlement && formatFCFA(r.settlement[i]?.amount)}
              </p>
            ))}
            <strong>
              {actual.reduce((s, x) => s + x.minutes, 0)} min{" "}
              {r.settlement && formatFCFA(r.settlement.reduce((s, x) => s + x.amount, 0))}
            </strong>
            <div />
            {print}
            <Button
              variant="outline"
              type="button"
              onClick={() =>
                downloadTableXlsx({
                  name: ref,
                  headers: [
                    "Référence",
                    "Matricule",
                    "Nom",
                    "Date",
                    "Début",
                    "Fin",
                    "Minutes",
                    "Régime",
                    ...(r.settlement ? ["Forfait", "FCFA"] : []),
                  ],
                  rows: actual.map((x, i) => [
                    ref,
                    x.code,
                    name(x.code),
                    x.date,
                    x.start ?? "",
                    x.end ?? "",
                    x.minutes,
                    labels[x.kind]!,
                    ...(r.settlement ? [r.settlement[i]?.rate ?? "", r.settlement[i]!.amount] : []),
                  ]),
                })
              }
            >
              Excel
            </Button>
          </article>
        )}
        {settle && (
          <form
            className={panel}
            onSubmit={(e) => {
              const v = fields(e);
              act.mutate({
                op: "settle",
                body: { rates, amounts: actual.map((_, i) => Number(v[i] || 0)) },
              });
            }}
          >
            <p>
              {l(
                "Semaine et fériés : saisir le montant légal calculé par la Paie. Vérifier les minima avant clôture.",
                "Enter payroll-calculated legal amounts for weekdays and holidays. Check minima before closing.",
              )}
            </p>
            {r.plan
              .filter((p) => actual.some((x) => x.code === p.code && x.kind === "weekend"))
              .map((p) => (
                <label key={p.id}>
                  {p.name} · {l("Forfait", "Rate")} / {r.actual?.base} min
                  <select
                    className={field}
                    required
                    value={rates[p.code] ?? ""}
                    onChange={(e) => rate({ ...rates, [p.code]: Number(e.target.value) })}
                  >
                    <option value="">—</option>
                    {[7500, 10000, 15000].map((n) => (
                      <option key={n} value={n}>
                        {formatFCFA(n)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            {actual.map(
              (x, i) =>
                x.minutes > 0 && (
                  <label className="block" key={i}>
                    {x.code} · {formatDate(x.date)} · {x.minutes} min · {labels[x.kind]}{" "}
                    {x.kind === "weekend" ? (
                      formatFCFA(
                        rates[x.code]
                          ? Math.round((rates[x.code]! * x.minutes) / r.actual!.base)
                          : null,
                      )
                    ) : (
                      <input
                        className={field}
                        name={String(i)}
                        type="number"
                        required
                        min="1"
                        placeholder="FCFA"
                      />
                    )}
                  </label>
                ),
            )}
            <Button>{l("Valider les montants et clôturer", "Confirm amounts and close")}</Button>
          </form>
        )}
        {(approve || check) && (
          <Button onClick={() => act.mutate({ op: approve ? "approve" : "check" })}>
            {approve
              ? l(
                  "Approuver et transmettre aux RH et à la Paie",
                  "Approve and forward to HR and payroll",
                )
              : l("Valider les heures réalisées", "Confirm actual hours")}
          </Button>
        )}
        {(approve || check || importing || settle) &&
          decision("return", l("Retourner au demandeur", "Return to requester"))}
        {own &&
          ["hod", "returned", "approved"].includes(r.stage) &&
          decision("cancel", l("Annuler la demande", "Cancel request"))}
        {error && (
          <p role="alert">
            {l(
              "Vérifiez les fenêtres PDF ou le fichier de pointage (matricule, date, début, fin).",
              "Check PDF windows or attendance file.",
            )}
          </p>
        )}
        {act.isError && <ErrorMessage />}
        <details>
          <summary>{l("Historique", "History")}</summary>
          {r.history.map((v, i) => (
            <div key={i} className="border-t py-2">
              {formatDateTime(v.at)} · {v.actor} · {labels[v.action]} {v.note}
              {v.proposal && (
                <>
                  <p>
                    {v.proposal.department} · HOD {v.proposal.hod}
                  </p>
                  <Schedule p={v.proposal} />
                </>
              )}
            </div>
          ))}
        </details>
      </fieldset>
    </details>
  );
}
export function OvertimeList({ focus }: { focus?: string | undefined }) {
  const [page, set] = useState(0);
  const q = useOvertime(page, focus),
    l = useText();
  if (q.isError)
    return (
      <p role="alert">
        {l(
          "Heures supplémentaires indisponibles. Vérifier le script 34.",
          "Overtime unavailable. Check migration 34.",
        )}
      </p>
    );
  const b = q.data;
  if (!b) return null;
  if (!b.rows.length && !page)
    return focus ? <p>{l("Demande inaccessible", "Request unavailable")}</p> : null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">{l("Heures supplémentaires", "Overtime")}</h2>
      {b.rows.map((r) => (
        <Review key={r.id + ":" + r.rev} r={r} b={b} focus={focus} />
      ))}
      {page > 0 && (
        <Button variant="outline" onClick={() => set(page - 1)}>
          ←
        </Button>
      )}
      {b.rows.length === 20 && (
        <Button variant="outline" onClick={() => set(page + 1)}>
          →
        </Button>
      )}
    </section>
  );
}
