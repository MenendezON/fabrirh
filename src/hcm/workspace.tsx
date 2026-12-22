import { Link, useLocation } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useI18n } from "@/lib/i18n";
import { usePermissions } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import {
  sections,
  type Area,
  scopedAreas,
  fields,
  personal,
  labels,
  indicators,
  states,
  expiry,
  printRecord,
  type Entry,
  type Choice,
} from "./model";

const input = "block w-full rounded-md border bg-background p-2 text-sm";
const today = () => new Date().toISOString().slice(0, 10);
async function action<T>(cmd: string, arg: Json = {}) {
  const { data, error } = await supabase.rpc("hcm_action", { cmd, arg });
  if (error) throw error;
  return data as T;
}
type Staff = { employee: string; position: string; matched: boolean };
async function readSection<T>(area: string, employee = "") {
  const { data, error } = await supabase.rpc("fiche_records", {
    area,
    employee_key: employee || null,
  });
  if (error) throw error;
  return data as T;
}
type Location = Area | "mine" | "history";
type Props = { area: Location; employee?: string };
export function Records({ area, employee = "" }: Props) {
  const hash = useLocation({ select: (location) => location.hash });
  const focus = area === "contracts" && (hash === "contract" || hash === "amendment") ? hash : "";
  const mine = area === "mine";
  const { t } = useI18n();
  const { canBeyondSelf } = usePermissions();
  const [open, setOpen] = useState(!!focus);
  const role = useQuery({
    queryKey: ["hcm-role"],
    enabled: !mine && canBeyondSelf("employees", "edit"),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_roles");
      if (error) throw error;
      return data;
    },
  });
  if (!mine && (!canBeyondSelf("employees", "edit") || !role.data?.includes("drh"))) return null;
  if (area !== "mine" && (area === "history" || scopedAreas.has(area)) !== !!employee) return null;
  return (
    <section className="my-5 rounded-lg border bg-card p-4">
      <Button
        variant="outline"
        className="h-auto max-w-full whitespace-normal text-left"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t(`records.${area}` as const)}
      </Button>
      {open && (area === "assignment" || area === "bank") && (
        <p className="mt-3 text-sm text-muted-foreground">
          {t(area === "assignment" ? "records.assignmentHelp" : "records.bankHelp")}
        </p>
      )}
      {open && (
        <Panel key={area + employee + focus} area={area} employee={employee} focus={focus} />
      )}
    </section>
  );
}
function Panel({ area, employee, focus }: Required<Props> & { focus: string }) {
  const mine = area === "mine";
  const journal = area === "history";
  const kinds: readonly string[] = mine || journal ? [] : sections[area];
  const [kind, setKind] = useState<string>(focus || kinds[0] || "");
  const organisation = area === "organisation" || area === "assignment";
  const [edit, setEdit] = useState<Entry>();
  const [history, setHistory] = useState<Entry[]>([]);
  const [saveCount, markSaved] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cache = useQueryClient();
  const list = useQuery({
    queryKey: ["hcm", area, employee],
    retry: false,
    queryFn: async () => {
      const entries = mine
        ? await action<Entry[]>("mine")
        : await readSection<Entry[]>(area, employee);
      const people: Choice[] = [];
      if (organisation) {
        for (let start = 0; ; start += 500) {
          const page = await supabase
            .from("employees")
            .select("id,matricule,first_names,last_name")
            .is("archived_at", null)
            .order("id")
            .range(start, start + 499);
          if (page.error) throw page.error;
          people.push(
            ...page.data.map((x) => ({
              id: x.id,
              name: x.matricule + " · " + x.first_names + " " + x.last_name,
            })),
          );
          if (page.data.length < 500) break;
        }
      }
      const [contracts, docs, types, staff, jobs, current] = await Promise.all([
        area === "contracts"
          ? supabase
              .from("contracts")
              .select("id,type,start_date")
              .eq("employee_id", employee)
              .is("archived_at", null)
          : null,
        area === "documents"
          ? supabase
              .from("documents")
              .select(
                "id,file_name,employee_id,document_type_id,document_date,created_at,expires_on",
              )
              .eq("employee_id", employee)
              .is("archived_at", null)
          : null,
        area === "documents" || area === "requirements"
          ? supabase
              .from("document_types")
              .select("id,name,retention_months")
              .is("archived_at", null)
          : null,
        area === "organisation" ? readSection<Staff[]>("staff") : [],
        organisation ? supabase.from("job_titles").select("id,name").is("archived_at", null) : null,
        area === "assignment"
          ? supabase
              .from("v_employee_current")
              .select("assignment_id,job_title_id,job_title_name,is_active")
              .eq("employee_id", employee)
              .maybeSingle()
          : null,
      ]);
      if (jobs?.error || current?.error) throw Error();
      if (contracts?.error || docs?.error || types?.error) throw Error();
      const options: Record<string, Choice[]> = {
        manager: people.filter((p) => p.id !== employee),
        job: jobs?.data ?? [],
        contract:
          contracts?.data.map((c) => ({
            id: c.id,
            name: c.type + " · " + c.start_date,
          })) ?? [],
        type: types?.data ?? [],
        document: docs?.data.map((d) => ({ id: d.id, name: d.file_name })) ?? [],
      };
      for (const key of ["group", "company", "cost", "position"])
        options[key] = entries
          .filter((x) => x.kind === key)
          .map((x) => ({ id: x.id, name: x.body["name"] ?? "" }));
      if (area === "assignment")
        options["position"] = entries
          .filter(
            (x) =>
              x.kind === "position" &&
              current?.data?.is_active &&
              current.data.job_title_id &&
              x.body["job"] === current.data.job_title_id,
          )
          .map((x) => ({
            id: x.id,
            name:
              x.body["name"] +
              " · " +
              (entries.find((c) => c.id === x.body["cost"])?.body["name"] ?? ""),
          }));
      return {
        current: current?.data,
        entries,
        people,
        options,
        staff,
        docs: docs?.data ?? [],
        types: types?.data ?? [],
      };
    },
  });
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch {
      setError(
        "Opération refusée ou indisponible. Vérifiez les droits, la version, les champs et les règles de conformité.",
      );
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    setEdit(undefined);
    setHistory([]);
    setError("");
  }
  async function change(cmd: string, x?: Entry, body?: Record<string, string>) {
    if (
      cmd !== "save" &&
      !window.confirm(
        cmd === "sign"
          ? "Je déclare avoir lu et je signe électroniquement cette version du texte."
          : "Confirmer cette action ?",
      )
    )
      return;
    await run(async () => {
      const result = await action(cmd, {
        employee: x?.employee ?? (personal.has(kind) ? employee : null),
        kind: x?.kind ?? kind,
        id: x?.id ?? null,
        rev: x?.rev ?? null,
        body:
          body && kind === "placement"
            ? { ...body, assignment: list.data?.current?.assignment_id ?? "" }
            : (body ?? null),
        consent: cmd === "sign" ? "yes" : "no",
      });
      if (cmd === "reveal") window.alert(String(result));
      reset();
      markSaved((n) => n + 1);
      await cache.invalidateQueries({ queryKey: ["hcm"] });
    });
  }
  if (list.isPending) return <p>Chargement…</p>;
  if (!list.data || list.isError)
    return <p role="alert">Dossier indisponible. Vérifiez les droits et le script SQL 20.</p>;
  const { entries, options, people, staff, docs, types } = list.data;
  const name = (key: string, id: string) => options[key]?.find((v) => v.id === id)?.name ?? id;
  const rows = mine || journal ? entries : entries.filter((x) => x.kind === kind);
  function card(x: Entry, past = false) {
    const count = staff.filter((y) => y.matched && y.position === x.id).length;
    return (
      <article
        key={x.id + "-" + x.rev}
        className="my-3 space-y-2 rounded-lg border p-4 text-sm break-words"
      >
        <h3 className="font-semibold">
          {fields[x.kind]?.[0]} · {states[x.state]} · v{x.rev}
        </h3>
        {!past &&
          x.kind === "placement" &&
          (!x.body["assignment"] ||
            x.body["assignment"] !== list.data?.current?.assignment_id ||
            !options["position"]?.some((p) => p.id === x.body["position"])) && (
            <p role="status">
              Rattachement à vérifier · Sélectionnez une fiche compatible avec le poste actuel.
            </p>
          )}
        {Object.entries(x.body).map(([key, val]) => (
          <div key={key} className="whitespace-pre-wrap">
            <strong>{labels[key] ?? key}</strong> · {name(key, val)}
          </div>
        ))}
        {x.kind === "position" && (
          <p>
            En poste {count} · Vacances {Math.max(0, Number(x.body["target"]) - count)} · Écart{" "}
            {count - Number(x.body["target"])}
          </p>
        )}
        {x.kind === "scenario" && (
          <p>Simulation uniquement · Le rattachement réel reste inchangé.</p>
        )}
        {x.kind === "share" && mine && (
          <p>Consultez ce fichier dans l’onglet Documents selon vos droits.</p>
        )}
        <p className="text-xs text-muted-foreground">
          {new Date(x.at_time).toLocaleString("fr-SN", {
            timeZone: "Africa/Dakar",
          })}{" "}
          · {x.actor}
        </p>
        {!past && (
          <div className="flex flex-wrap gap-2">
            {mine && x.state === "approved" && (
              <Button onClick={() => change("sign", x)}>Lire puis signer</Button>
            )}
            {["contract", "amendment", "position"].includes(x.kind) && (
              <Button
                variant="outline"
                onClick={(ev) => printRecord(ev.currentTarget.closest("article")!)}
              >
                Imprimer / PDF
              </Button>
            )}
            {!mine && (
              <>
                {["active", "consulted", "rejected"].includes(x.state) && (
                  <Button variant="outline" onClick={() => setEdit(x)}>
                    Modifier
                  </Button>
                )}
                {x.state === "pending" && (
                  <>
                    <Button onClick={() => change("approve", x)}>Approuver</Button>
                    <Button variant="outline" onClick={() => change("reject", x)}>
                      Retour en rédaction
                    </Button>
                  </>
                )}
                {x.kind === "bank" && (
                  <Button variant="outline" onClick={() => change("reveal", x)}>
                    Afficher sous MFA
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() =>
                    run(async () =>
                      setHistory(
                        await action<Entry[]>("history", {
                          id: x.id,
                          employee: x.employee,
                        }),
                      ),
                    )
                  }
                >
                  Historique
                </Button>
                {!["approved", "signed"].includes(x.state) && (
                  <Button variant="ghost" onClick={() => change("archive", x)}>
                    Archiver
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </article>
    );
  }
  return (
    <fieldset disabled={busy} className="mt-4 min-w-0 space-y-4">
      {!mine && !journal && (
        <>
          {kinds.length > 1 && (
            <div>
              <label>
                Fonction
                <select
                  className={input}
                  value={kind}
                  onChange={(e) => {
                    reset();
                    setKind(e.target.value);
                  }}
                >
                  {kinds.map((k) => (
                    <option key={k} value={k}>
                      {fields[k]?.[0]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {area === "assignment" && (
            <p className="text-sm">
              Poste de référence · {list.data.current?.job_title_name ?? "Aucun poste actif"}.
              Seules les fiches du poste actuel peuvent être rattachées.
            </p>
          )}
          {area === "organisation" && <Structure entries={entries} people={people} staff={staff} />}
          {organisation && <Tree people={people} records={entries} employee={employee} />}
          {area === "documents" && (
            <Folder
              key={employee}
              employee={employee}
              entries={entries}
              docs={docs}
              types={types}
            />
          )}
          {area === "reports" && <Reports entries={entries} />}
          {kind === "placement" && !options["position"]?.length ? (
            <p>
              Complétez l’affectation principale et associez une fiche au même poste dans
              Organisation.
            </p>
          ) : (
            <Editor
              key={[kind, employee, edit?.id, edit?.rev, saveCount].join("-")}
              kind={kind}
              edit={edit}
              entries={entries}
              options={options}
              cancel={reset}
              save={(b) => change("save", edit, b)}
            />
          )}
        </>
      )}
      {error && (
        <p className="text-destructive" role="alert">
          {error}
        </p>
      )}
      {!rows.length && <p className="text-muted-foreground">Aucune fiche visible.</p>}
      {rows.map((x) => card(x, journal))}
      {!mine && !journal && (
        <Button
          variant="outline"
          onClick={() =>
            run(async () =>
              setHistory(
                await action<Entry[]>("journal", {
                  kind,
                  employee: employee || null,
                }),
              ),
            )
          }
        >
          Toutes les versions, archives incluses
        </Button>
      )}
      {!!history.length && (
        <aside>
          <Button variant="outline" onClick={() => setHistory([])}>
            Fermer l’historique
          </Button>
          {history.map((x) => card(x, true))}
        </aside>
      )}
    </fieldset>
  );
}

function Editor({
  kind,
  edit,
  entries,
  options,
  cancel,
  save,
}: {
  kind: string;
  edit: Entry | undefined;
  entries: Entry[];
  options: Record<string, Choice[]>;
  cancel: () => void;
  save: (b: Record<string, string>) => void;
}) {
  const [content, setContent] = useState(edit?.body["text"] ?? "");
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-3 rounded-lg bg-muted/50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const b = Object.fromEntries(Array.from(data, ([k, v]) => [k, String(v).trim()])) as Record<
          string,
          string
        >;
        if (kind === "placement" || kind === "share") {
          const key = kind === "placement" ? "position" : "document";
          b["name"] = options[key]?.find((o) => o.id === b[key])?.name ?? "";
        }
        if (kind === "report") {
          b["indicators"] = data.getAll("indicators").join(",");
          if (!b["indicators"]) return setError("Choisissez un indicateur.");
        }
        if (kind === "measure" && Number(b["lost"]) > Number(b["hours"]))
          return setError("Absence supérieure aux heures prévues.");
        setError("");
        save(b);
      }}
    >
      <h3 className="font-semibold">
        {edit ? "Modifier" : "Créer"} · {fields[kind]?.[0]}
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ...(["placement", "share"].includes(kind) ? [] : ["name"]),
          ...fields[kind]!.slice(1),
        ].map((key) => {
          const value = edit?.body[key] ?? "";
          const required = !["notes", "team"].includes(key);
          if (key === "indicators")
            return (
              <fieldset key={key} className="sm:col-span-2">
                <legend>Indicateurs</legend>
                {Object.entries(indicators).map(([k, v]) => (
                  <label key={k} className="mr-4 inline-block">
                    <input
                      type="checkbox"
                      name={key}
                      value={k}
                      defaultChecked={value.split(",").includes(k)}
                    />{" "}
                    {v}
                  </label>
                ))}
              </fieldset>
            );
          if (key === "monthly")
            return (
              <label key={key}>
                <input name={key} type="checkbox" defaultChecked={value === "on"} /> {labels[key]}
              </label>
            );
          const numeric = [
            "target",
            "months",
            "hours",
            "lost",
            "output",
            "hiring",
            "training",
            "budget",
            "actual",
          ].includes(key);
          return (
            <label key={key} className={key === "text" ? "sm:col-span-2" : ""}>
              {key === "name" && kind === "measure" ? "Nom exact de l’unité" : labels[key]}
              {options[key] ? (
                <select className={input} name={key} defaultValue={value} required>
                  <option value="">Choisir…</option>
                  {options[key].map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              ) : key === "text" ? (
                <textarea
                  className={input}
                  name={key}
                  rows={7}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                />
              ) : (
                <input
                  className={input}
                  name={key}
                  defaultValue={value}
                  required={required}
                  autoComplete="off"
                  min={numeric ? 0 : undefined}
                  type={
                    numeric
                      ? "number"
                      : ["date", "start", "end", "birth"].includes(key)
                        ? "date"
                        : key === "account"
                          ? "password"
                          : "text"
                  }
                />
              )}
            </label>
          );
        })}
      </div>
      {["contract", "amendment"].includes(kind) &&
        entries
          .filter((x) => x.kind === "clause")
          .map((c) => (
            <Button
              key={c.id}
              type="button"
              variant="outline"
              onClick={() => setContent(content + "\n" + c.body["text"])}
            >
              + {c.body["name"]}
            </Button>
          ))}
      {error && <p role="alert">{error}</p>}
      <div>
        <Button type="submit">
          {["contract", "amendment"].includes(kind) ? "Soumettre à validation" : "Enregistrer"}
        </Button>
        {edit && (
          <Button type="button" variant="ghost" onClick={cancel}>
            Annuler
          </Button>
        )}
      </div>
    </form>
  );
}

function Tree({
  people,
  records,
  employee,
}: {
  people: Choice[];
  records: Entry[];
  employee: string;
}) {
  const [date, setDate] = useState(today());
  const [simulation, preview] = useState("");
  const org = useQuery({
    queryKey: ["hcm", "tree", date],
    enabled: !!date,
    queryFn: () => action<{ employee: string; manager: string | null }[]>("org", { date }),
  });
  const manager = new Map(org.data?.map((x) => [x.employee, x.manager]));
  const delegated = records.find(
    (x) => x.kind === "delegation" && x.body["start"]! <= date && x.body["end"]! >= date,
  );
  if (delegated && employee && delegated.body["manager"]) {
    for (const [id, head] of manager)
      if (head === employee && id !== delegated.body["manager"])
        manager.set(id, delegated.body["manager"]);
  }
  const scenario = records.find((x) => x.id === simulation);
  if (scenario && employee && scenario.body["manager"])
    manager.set(employee, scenario.body["manager"]);
  const byId = new Map(people.map((p) => [p.id, p.name]));
  function chain(id: string) {
    const path: string[] = [];
    const seen = new Set<string>();
    let current: string | null | undefined = id;
    while (current) {
      if (seen.has(current)) return "Cycle détecté";
      seen.add(current);
      path.unshift(byId.get(current) ?? "Ancien salarié");
      current = manager.get(current);
    }
    return path.join(" → ");
  }
  return (
    <details>
      <summary className="cursor-pointer font-medium">
        Organigramme historique et simulation
      </summary>
      <label>
        Date
        <input
          className={input}
          type="date"
          max={today()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <label>
        Scénario
        <select className={input} value={simulation} onChange={(e) => preview(e.target.value)}>
          <option value="">Rattachements à cette date</option>
          {records
            .filter((x) => x.kind === "scenario")
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.body["name"]}
              </option>
            ))}
        </select>
      </label>
      {delegated && (
        <p>
          Délégation en cours sur le dossier sélectionné · aperçu fonctionnel sans transfert de
          droits
        </p>
      )}
      {org.isError && <p role="alert">Historique indisponible</p>}
      <ul className="max-h-64 overflow-auto">
        {Array.from(manager.keys(), (id) => (
          <li key={id} className="border-b py-1">
            {chain(id)}
          </li>
        ))}
      </ul>
    </details>
  );
}
type Doc = {
  id: string;
  file_name: string;
  document_type_id: string;
  document_date: string | null;
  created_at: string;
  expires_on: string | null;
};
function Folder({
  employee,
  entries,
  docs,
  types,
}: {
  employee: string;
  entries: Entry[];
  docs: Doc[];
  types: (Choice & { retention_months: number | null })[];
}) {
  const [q, search] = useState("");
  const classes = useQuery({
    queryKey: ["hcm", "classes", employee],
    queryFn: () => action<{ document: string; label: string }[]>("classes", { employee }),
  });
  const results = useQuery({
    queryKey: ["hcm", "search", employee, q],
    enabled: q.length > 0,
    queryFn: () => action<{ document: string; excerpt: string }[]>("find", { employee, q }),
  });
  const policies = entries.filter((x) => x.kind === "policy");
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">Contrôle des pièces obligatoires</h3>
      {policies.map((p) => (
        <p key={p.id}>
          {p.body["name"]} ·{" "}
          {docs.some(
            (d) =>
              d.document_type_id === p.body["type"] && (!d.expires_on || d.expires_on >= today()),
          )
            ? "Présent"
            : "Manquant ou expiré"}
        </p>
      ))}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(String(new FormData(e.currentTarget).get("q")).trim());
        }}
      >
        <input
          className={input}
          aria-label="Contenu documentaire"
          name="q"
          placeholder="Rechercher dans le texte OCR"
        />
        <Button>Rechercher</Button>
      </form>
      {results.isError && <p role="alert">Index indisponible</p>}
      {q && results.data?.length === 0 && <p>Aucun texte indexé correspondant.</p>}
      {docs.map((d) => {
        const policy = policies.find((x) => x.body["type"] === d.document_type_id);
        const months = Number(
          policy?.body["months"] ??
            types.find((x) => x.id === d.document_type_id)?.retention_months,
        );
        const due = months ? expiry(d.document_date ?? d.created_at.slice(0, 10), months) : null;
        return (
          <p key={d.id} className="break-words text-sm">
            {d.file_name}{" "}
            {classes.data
              ?.filter((c) => c.document === d.id)
              .map((c) => " · " + c.label)
              .join("")}
            {due && " · Révision " + due + (due <= today() ? " (à traiter)" : "")}{" "}
            {results.data?.find((y) => y.document === d.id)?.excerpt}
          </p>
        );
      })}
    </section>
  );
}
function Reports({ entries }: { entries: Entry[] }) {
  const [period, set] = useState<string[]>([]);
  const [report, select] = useState("");
  const conf = entries.find((x) => x.id === report)?.body;
  const team = conf?.["team"] ?? "";
  const data = useQuery({
    queryKey: ["hcm", "reports", period, team],
    enabled: period.length === 4,
    queryFn: async () =>
      Promise.all(
        [0, 2].map(async (i) => {
          const result = await supabase.rpc("hcm_metrics", {
            d1: period[i]!,
            d2: period[i + 1]!,
            team,
          });
          if (result.error) throw result.error;
          return result.data as Record<string, number | null>;
        }),
      ),
  });
  return (
    <section className="space-y-3">
      <label>
        Rapport
        <select className={input} value={report} onChange={(e) => select(e.target.value)}>
          <option value="">Tous les indicateurs</option>
          {entries
            .filter((x) => x.kind === "report")
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.body["name"]}
              </option>
            ))}
        </select>
      </label>
      <form
        className="grid gap-2 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          set(Array.from(new FormData(e.currentTarget).values(), String));
        }}
      >
        {["Début A", "Fin A", "Début B", "Fin B"].map((key) => (
          <label key={key}>
            {key}
            <input className={input} type="date" name={key} required />
          </label>
        ))}
        <Button>Comparer</Button>
      </form>
      {data.isError && <p role="alert">Vérifiez les périodes et les habilitations.</p>}
      {data.data && (
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th>Indicateur</th>
                <th>A</th>
                <th>B</th>
                <th>B − A</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(indicators)
                .filter(([k]) => !conf || conf["indicators"]?.split(",").includes(k))
                .map(([k, v]) => {
                  const a = data.data[0]?.[k],
                    b = data.data[1]?.[k];
                  return (
                    <tr className="border-t" key={k}>
                      <td>{v}</td>
                      {[a, b, a != null && b != null ? b - a : null].map((n, i) => (
                        <td key={i} className="text-right">
                          {n?.toLocaleString("fr-SN", {
                            maximumFractionDigits: 2,
                          }) ?? "—"}
                        </td>
                      ))}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Structure({
  entries,
  people,
  staff,
}: {
  entries: Entry[];
  people: Choice[];
  staff: Staff[];
}) {
  const [company, select] = useState("");
  const find = (key: string | undefined) => entries.find((x) => x.id === key);
  const positions = entries.filter(
    (x) => x.kind === "position" && (!company || find(x.body["cost"])?.body["company"] === company),
  );
  const count = positions.reduce((n, x) => n + Number(x.body["target"]), 0);
  const active = staff.filter((s) => s.matched && positions.some((x) => x.id === s.position));
  return (
    <details>
      <summary className="cursor-pointer font-medium">
        Effectifs par entreprise et centre de coûts
      </summary>
      {staff.some((x) => !x.matched) && (
        <div className="my-3 rounded border p-3">
          <p>À rapprocher du poste officiel · exclus du décompte</p>
          {staff
            .filter((x) => !x.matched)
            .map((x) => (
              <Link
                className="block underline"
                key={x.employee}
                to="/employes/$employeeId"
                params={{ employeeId: x.employee }}
                search={{ onglet: "poste" }}
              >
                {people.find((p) => p.id === x.employee)?.name ?? x.employee}
              </Link>
            ))}
        </div>
      )}
      <label>
        Entreprise
        <select value={company} className={input} onChange={(e) => select(e.target.value)}>
          <option value="">Toutes</option>
          {entries
            .filter((x) => x.kind === "company")
            .map((x) => (
              <option key={x.id} value={x.id}>
                {find(x.body["group"])?.body["name"]} · {x.body["name"]}
              </option>
            ))}
        </select>
      </label>
      <p>
        Prévu {count} · En poste {active.length}
      </p>
      {positions.map((x) => {
        const assigned = active.filter((s) => s.position === x.id);
        const cost = find(x.body["cost"]);
        return (
          <div className="border-b py-2" key={x.id}>
            <strong>
              {find(cost?.body["company"])?.body["name"]} · {cost?.body["name"]} · {x.body["name"]}
            </strong>
            <p>
              {assigned.length} / {x.body["target"]} ·{" "}
              {Math.max(0, Number(x.body["target"]) - assigned.length)} vacant(s)
            </p>
            {assigned.map((s) => (
              <p key={s.employee}>{people.find((p) => p.id === s.employee)?.name}</p>
            ))}
          </div>
        );
      })}
    </details>
  );
}
