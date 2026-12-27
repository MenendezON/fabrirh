import { useDepartureAccess } from "./departure-access";
import { chartEmployeesQuery } from "@/lib/org-chart";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { printRecord, managedReasons } from "./model";

const label: Record<string, string> = {
  proposed: "À valider",
  approved: "Départ planifié",
  blocked: "Traitement bloqué",
  effective: "Sortie enregistrée",
  archived: "Archivé",
  cancelled: "Annulé",
  propose: "Ouverture",
  approve: "Validation",
  cancel: "Annulation",
  archive: "Archivage",
  it: "Informatique",
  equipment: "Équipements de travail",
  pay: "Paie",
  hr: "Ressources humaines",
  interview: "Entretien de départ",
};
const instructions: Record<string, string> = {
  it: "Inventaire, restitution du matériel et fermeture des accès externes",
  equipment: "Outillage, clés, badge et équipements de protection",
  pay: "Référence du décompte validé par la paie",
  hr: "Remise du certificat et des documents de fin de contrat",
  interview: "Date, compte rendu ou motif de dispense",
};
type EventRow = {
  task: string;
  actor: string | null;
  at: string;
  details: { note?: string; amount?: number; ok?: boolean; roles?: number };
};
type Case = {
  id: string;
  full_name?: string;
  name: string;
  employee: string;
  last_day: string;
  stage: string;
  tasks: string[];
  events: EventRow[];
  canApprove: boolean;
  reason?: string;
  employer?: string;
  position?: string;
  hired?: string;
  evidence?: string;
  pension?: string;
  retention?: number;
  review?: string;
  failure?: string;
};
const input = "block w-full rounded-md border bg-background p-2 text-sm";
const date = (s: string) => new Date(s).toLocaleDateString("fr-SN", { timeZone: "Africa/Dakar" });
const required = ["interview", "it", "equipment", "pay", "hr"];
function latest(d: Case, t: string) {
  return d.events.find((x) => x.task === t)?.details.ok === true;
}

function outstanding(d: Case) {
  if (!["approved", "blocked", "effective"].includes(d.stage)) return [];
  return required.filter(
    (task) => d.tasks.includes(task === "interview" ? "hr" : task) && !latest(d, task),
  );
}
type Context = { employee?: string; active?: boolean; mode?: "desk" | "pending" | "employee" };
export function Departures({ employee = "", active = false, mode = "employee" }: Context) {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();
  const { roles, user, allowed } = useDepartureAccess();
  if (roles.isPending) return mode === "desk" ? <p>Chargement…</p> : null;
  if (roles.isError) return <p role="alert">Impossible de vérifier vos droits sur les départs.</p>;
  if (!allowed || !user)
    return mode === "desk" ? <p role="alert">{t("guard.noPermission")}</p> : null;
  const desk = (
    <Desk
      key={employee}
      employee={employee}
      hr={active && roles.data.includes("drh")}
      pending={mode === "pending"}
      userId={user.id}
      ownEmployee={user.employeeId}
    />
  );
  if (mode !== "employee") return desk;
  return (
    <section className="mb-5 rounded-xl border bg-card p-4">
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t("departures.open")}
      </Button>
      {open && desk}
    </section>
  );
}

function EmployeeChoice({ own }: { own: string | null }) {
  const staff = useQuery(chartEmployeesQuery);

  return (
    <label className="sm:col-span-2">
      Salarié
      <select name="employee" className={input} required defaultValue="">
        <option value="">
          {staff.isError
            ? "Liste des salariés indisponible"
            : staff.isPending
              ? "Chargement…"
              : "Choisir un salarié"}
        </option>
        {staff.data
          ?.filter((x) => x.employee_id && x.employee_id !== own)
          .map((x) => (
            <option key={x.employee_id} value={x.employee_id!}>
              {x.matricule} · {x.first_names} {x.last_name}
            </option>
          ))}
      </select>
    </label>
  );
}

function Desk({
  hr,
  employee,
  pending,
  userId,
  ownEmployee,
}: {
  hr: boolean;
  employee: string;
  pending: boolean;
  userId: string;
  ownEmployee: string | null;
}) {
  const { t: translate } = useI18n();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("Démission");
  const [filter, setFilter] = useState("");
  const cases = useQuery({
    queryKey: ["departures", userId],
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("departures");
      if (error) throw error;
      return data as Case[];
    },
  });
  async function act(op: string, id: string, ev?: FormEvent<HTMLFormElement>) {
    ev?.preventDefault();
    const form = ev?.currentTarget;
    const p: Record<string, string> = { id };
    if (form)
      new FormData(form).forEach((v, k) => {
        p[k] = String(v).trim();
      });
    if (
      op === "approve" &&
      !window.confirm(
        "Confirmer la sortie et le retrait automatique des rôles FabriRH après le dernier jour travaillé ?",
      )
    )
      return;
    if (
      op === "archive" &&
      !window.confirm("Figer ce dossier et démarrer sa durée de conservation ?")
    )
      return;
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.rpc("departure_action", { op, p });
      if (error) throw error;
      form?.reset();
      if (op === "propose") setReason("Démission");
      await cache.invalidateQueries({ queryKey: ["departures"] });
      setMessage("Dossier mis à jour.");
    } catch {
      setMessage(
        "Action refusée. Vérifiez les droits, les dates du contrat, les champs et l’état du dossier.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (cases.isPending) return pending ? null : <p>Chargement…</p>;
  if (cases.isError)
    return <p role="alert">Départs indisponibles. Vérifiez la migration 19 et vos droits.</p>;
  const rows = cases.data.filter((d) =>
    pending
      ? d.stage === "proposed"
        ? d.canApprove && d.tasks.includes("hr")
        : outstanding(d).length > 0
      : (!employee || employee === d.employee) && (!filter || filter === d.stage),
  );
  if (pending && !rows.length) return message ? <p role="status">{message}</p> : null;
  return (
    <fieldset disabled={busy} className="mt-4 min-w-0 space-y-4 rounded-xl border bg-card p-4">
      {pending && (
        <h2 className="font-semibold">
          {translate("departures.pending")} ({rows.length})
        </h2>
      )}
      {hr && (
        <details>
          <summary className="cursor-pointer font-semibold">Préparer un départ</summary>
          <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => act("propose", "", e)}>
            {employee ? (
              <input type="hidden" name="employee" value={employee} />
            ) : (
              <EmployeeChoice own={ownEmployee} />
            )}
            <label>
              Motif
              <select
                name="reason"
                className={input}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                {managedReasons.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Entrée dans l’entreprise
              <input className={input} name="hired" type="date" required />
            </label>
            <label>
              Dernier jour travaillé
              <input className={input} name="day" type="date" required />
            </label>
            <label>
              Employeur
              <input className={input} name="employer" required />
            </label>
            <label>
              Fonctions exercées et périodes
              <textarea className={input} name="position" required />
            </label>
            <label>
              Notification, préavis et référence de la décision
              <textarea name="note" className={input} required />
            </label>
            {reason === "Départ à la retraite" && (
              <label>
                Vérification des droits, dossier de pension et date de transmission
                <textarea name="pension" className={input} required />
              </label>
            )}
            <label>
              Durée de conservation validée par RH (mois)
              <input type="number" min="1" name="months" className={input} required />
            </label>
            <p className="text-sm sm:col-span-2">
              Après validation par une autre DRH, les rôles FabriRH seront retirés après le dernier
              jour travaillé, même si des quitus manquent. Une date passée déclenche le traitement
              au prochain passage.
            </p>
            <Button type="submit">Soumettre</Button>
          </form>
        </details>
      )}
      {!pending && (
        <label>
          État
          <select className={input} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">
              Tous les dossiers (
              {cases.data.filter((x) => !employee || x.employee === employee).length})
            </option>
            {["proposed", "approved", "blocked", "effective", "archived", "cancelled"].map((s) => (
              <option key={s} value={s}>
                {label[s]}
              </option>
            ))}
          </select>
        </label>
      )}
      <p role="status">{message}</p>
      {!rows.length && <p>Aucun dossier visible.</p>}
      {rows.map((d) => {
        const manager = d.tasks.includes("hr");
        const complete = required.every((t) => latest(d, t));
        const tasks = pending ? outstanding(d) : manager ? required : d.tasks;
        return (
          <details key={d.id} className="rounded-lg border p-3">
            <summary className="cursor-pointer font-medium">
              {d.name} · {date(d.last_day)} · {label[d.stage]}
            </summary>
            <div className="mt-3 space-y-3 text-sm">
              {manager && (
                <div className="whitespace-pre-wrap break-words">
                  <p>
                    {d.reason} · {d.employer} · {d.position}
                  </p>
                  <p>Entrée le {date(d.hired!)}</p>
                  <p>{d.evidence}</p>
                  <p>{d.pension}</p>
                  <p>
                    Conservation {d.retention} mois {d.review && " · Révision le " + date(d.review)}
                  </p>
                  {d.failure && (
                    <p role="alert">
                      Échec {d.failure}. Contrôler le contrat, une éventuelle réembauche et la
                      présence d’un autre administrateur IT.
                    </p>
                  )}
                </div>
              )}
              {d.stage === "proposed" &&
                manager &&
                (d.canApprove ? (
                  <Button onClick={() => act("approve", d.id)}>Valider le départ</Button>
                ) : (
                  <p>Validation par une seconde DRH requise.</p>
                ))}
              {!pending && manager && ["proposed", "approved", "blocked"].includes(d.stage) && (
                <form onSubmit={(e) => act("cancel", d.id, e)}>
                  <label>
                    Motif d’annulation
                    <input className={input} required name="note" />
                  </label>
                  <Button type="submit" variant="outline">
                    Annuler le départ
                  </Button>
                </form>
              )}
              {["approved", "blocked", "effective"].includes(d.stage) &&
                tasks.map((t) => (
                  <details key={t} className="rounded border p-2">
                    <summary className="cursor-pointer">
                      {label[t]} · {latest(d, t) ? "Validé" : "En attente"}
                    </summary>
                    {(d.tasks.includes(t) || (t === "interview" && manager)) && (
                      <form className="space-y-2" onSubmit={(e) => act(t, d.id, e)}>
                        <label>
                          {instructions[t]}
                          <textarea className={input} name="note" required />
                        </label>
                        {t === "pay" && (
                          <label>
                            Solde net du décompte (FCFA)
                            <input
                              name="amount"
                              type="number"
                              step="1"
                              className={input}
                              required
                            />
                          </label>
                        )}
                        <label>
                          <input type="checkbox" name="ok" value="true" />{" "}
                          {t === "interview" ? "Entretien traité" : "Quitus accordé"}
                        </label>
                        <Button type="submit" variant="outline">
                          Enregistrer l’avis
                        </Button>
                      </form>
                    )}
                  </details>
                ))}
              {!pending && manager && ["effective", "archived"].includes(d.stage) && (
                <article className="rounded border p-4">
                  <h3>Certificat de travail</h3>
                  <p>
                    {d.employer} certifie avoir employé {d.full_name} du {date(d.hired!)} au{" "}
                    {date(d.last_day)}.
                  </p>
                  <p>Fonctions exercées et périodes</p>
                  <p className="whitespace-pre-wrap">{d.position}</p>
                  <p>Fait le {date(new Date().toISOString())}.</p>
                  <p>Nom, qualité et signature de l’employeur</p>
                  <Button
                    variant="outline"
                    onClick={(e) => printRecord(e.currentTarget.closest("article")!)}
                  >
                    Imprimer / PDF
                  </Button>
                </article>
              )}
              {!pending && manager && d.stage === "effective" && (
                <Button disabled={!complete} onClick={() => act("archive", d.id)}>
                  Archiver le dossier complet
                </Button>
              )}
              {!pending && <h4>Historique</h4>}
              {!pending &&
                d.events.map((x, i) => (
                  <p className="break-words" key={i}>
                    {date(x.at)} · {label[x.task]} · {x.actor ?? "Tâche automatique"}{" "}
                    {x.details.note}{" "}
                    {x.details.amount != null && x.details.amount.toLocaleString("fr-SN") + " FCFA"}{" "}
                    {x.details.roles != null && x.details.roles + " rôle(s) retiré(s)"}{" "}
                    {x.details.ok != null && (x.details.ok ? " · Validé" : " · En attente")}
                  </p>
                ))}
            </div>
          </details>
        );
      })}
    </fieldset>
  );
}
