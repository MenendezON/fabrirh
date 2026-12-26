import { useState, useRef, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";

export type TravelDetails = {
  beneficiary: string;
  beneficiaries?: { name: string }[];
  version?: number;
  reason: string;
  origin: string;
  destination: string;
  start: string;
  end: string;
  comment: string;
};
const field = "mt-1 block w-full rounded-md border bg-background px-3 py-2 text-sm";
export function TravelForm({
  request,
  email,
  onSaved,
}: {
  request?: { id: string; details: TravelDetails };
  email: string;
  onSaved: () => void;
}) {
  const { lang } = useI18n();
  const l = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const d = request?.details;
  const initial = d?.beneficiaries ?? [{ name: d?.beneficiary ?? "" }];
  const serial = useRef(initial.length);
  const [people, setPeople] = useState(() =>
    initial.map((p, index) => ({ key: index, name: p.name })),
  );
  const [start, setStart] = useState(d?.start ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reasons = [
    l("Congés", "Leave"),
    l("Nouvelle embauche", "New hire"),
    l("Mission personnel MMD", "MMD staff assignment"),
    l("Motif personnel", "Personal reasons"),
    l("Fin de contrat", "End of contract"),
    l("Licenciement", "Dismissal"),
    l("Mission partenaire externe", "External partner assignment"),
    l("Autre", "Other"),
  ];
  if (d?.reason && !reasons.includes(d.reason)) reasons.push(d.reason);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const get = (k: string) => String(data.get(k) ?? "").trim();
    const beneficiaries = people.map((p) => ({
      name: p.name.trim(),
      passport: get("passport-" + p.key),
      previous: p.key,
    }));
    const details = {
      beneficiaries,
      origin: get("origin"),
      destination: get("destination"),
      reason: get("reason"),
      start,
      end: get("end"),
      comment: get("comment"),
    };
    if (details.end && details.end < start) {
      setError(
        l(
          "Le retour doit suivre le départ ou avoir lieu le même jour.",
          "Return cannot precede departure.",
        ),
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.rpc("fr_requests", {
        op: request ? "resubmit" : "create",
        body: { kind: "travel", id: request?.id ?? null, version: d?.version ?? 1, details },
      });
      if (error) throw error;
      form.reset();
      setPeople([{ key: serial.current++, name: "" }]);
      setStart("");
      onSaved();
    } catch (err) {
      const code = (err as { message?: string }).message;
      setError(
        code === "NO_MANAGER"
          ? l(
              "Aucun supérieur actif associé. Contactez les RH.",
              "No active manager linked. Contact HR.",
            )
          : code === "PASSPORT_KEY"
            ? l(
                "La clé de chiffrement des passeports manque. Contactez l’IT.",
                "Passport encryption is not configured. Contact IT.",
              )
            : code === "Passengers"
              ? l(
                  "Vérifiez les noms et les numéros de passeport. Chaque numéro doit être unique.",
                  "Check names and passport numbers. Each number must be unique.",
                )
              : l(
                  "Envoi impossible. Vérifiez les dates et l’état de la demande.",
                  "Submission failed. Check dates and request status.",
                ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <p>
        {email} ·{" "}
        {l(
          "Demandeur et date enregistrés automatiquement",
          "Requester and date recorded automatically",
        )}
      </p>
      <fieldset disabled={busy} className="space-y-3">
        {people.map((p, i) => {
          const keep =
            !!d?.beneficiaries?.[p.key] && d.beneficiaries[p.key]?.name === p.name.trim();
          return (
            <div
              key={p.key}
              className="grid items-start gap-3 rounded-lg border p-3 sm:grid-cols-2"
            >
              <label>
                {l("Bénéficiaire", "Beneficiary")} {i + 1}
                <input
                  className={field}
                  required
                  maxLength={200}
                  value={p.name}
                  onChange={(e) =>
                    setPeople(
                      people.map((row) =>
                        row.key === p.key ? { ...row, name: e.target.value } : row,
                      ),
                    )
                  }
                />
              </label>
              <label>
                {l("Numéro de passeport", "Passport number")} {i + 1}
                <input
                  className={field}
                  name={"passport-" + p.key}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={40}
                  pattern={"[A-Za-z0-9\\x2D]+"}
                  required={!keep}
                  placeholder={
                    keep ? l("Vide pour conserver le numéro", "Leave blank to keep number") : ""
                  }
                />
              </label>
              {people.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPeople(people.filter((row) => row.key !== p.key))}
                >
                  {l("Retirer le bénéficiaire", "Remove beneficiary")} {i + 1}
                </Button>
              )}
            </div>
          );
        })}
        <Button
          type="button"
          variant="outline"
          onClick={() => setPeople([...people, { key: serial.current++, name: "" }])}
        >
          {l("+ Ajouter un bénéficiaire", "+ Add beneficiary")}
        </Button>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            {l("Départ de", "Departing from")}
            <input
              className={field}
              name="origin"
              required
              defaultValue={d?.origin}
              maxLength={500}
            />
          </label>
          <label>
            {l("Arrivée", "Arrival")}
            <input
              className={field}
              name="destination"
              required
              defaultValue={d?.destination}
              maxLength={500}
            />
          </label>
          <label>
            {l("Date de départ", "Departure date")}
            <input
              className={field}
              type="date"
              required
              value={start}
              onChange={(e) => setStart(e.target.value)}
              min={new Date().toISOString().slice(0, 10)}
            />
          </label>
          <label>
            {l("Retour (facultatif)", "Return (optional)")}
            <input className={field} name="end" type="date" min={start} defaultValue={d?.end} />
          </label>
          <label>
            {l("Motif", "Reason")}
            <select name="reason" className={field} required defaultValue={d?.reason ?? ""}>
              <option value="">—</option>
              {reasons.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            {l("Commentaires", "Comments")}
            <input className={field} name="comment" maxLength={500} defaultValue={d?.comment} />
          </label>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {request
          ? l("Corriger et renvoyer au supérieur", "Revise and resubmit")
          : l("Soumettre", "Submit")}
      </Button>
    </form>
  );
}
