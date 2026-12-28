import { DraftTools } from "./request-tools";
import { AirportCity } from "./airport-city";
import { useEffect, useId, useState, useRef, type FormEvent } from "react";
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
  tripType?: "one_way" | "round_trip";
  end: string;
  comment: string;
};
const field = "mt-1 block w-full rounded-md border bg-background px-3 py-2 text-sm";
export function TravelForm({
  draft,
  request,
  email,
  onSaved,
}: {
  draft?: (TravelDetails & { people?: string[] }) | undefined;
  request?: { id: string; details: TravelDetails };
  email: string;
  onSaved: () => void;
}) {
  const { lang } = useI18n();
  const l = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const d = request?.details ?? draft;
  const initial = draft?.people?.map((name) => ({ name })) ??
    d?.beneficiaries ?? [{ name: d?.beneficiary ?? "" }];
  const serial = useRef(initial.length);
  const [people, setPeople] = useState(() =>
    initial.map((p, index) => ({ key: index, name: p.name })),
  );
  const [roundTrip, setRoundTrip] = useState(
    d?.tripType ? d.tripType === "round_trip" : Boolean(d?.end),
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
      tripType: roundTrip ? "round_trip" : "one_way",
      end: roundTrip ? get("end") : "",
      comment: get("comment"),
    };
    if (roundTrip && (!details.end || details.end < start)) {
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
      setRoundTrip(false);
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
    <form
      onClick={(e) => {
        if (
          (e.target as Element).closest("[role=option],fieldset button[type=button]") &&
          !(e.target as Element).closest("details")
        )
          e.currentTarget.dispatchEvent(new Event("change"));
      }}
      onSubmit={submit}
      className="space-y-4"
    >
      {request && <p>{email}</p>}
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <h3 className="font-semibold">{l("Bénéficiaires", "Travelers")}</h3>
        {people.map((p, i) => {
          const keep =
            !!d?.beneficiaries?.[p.key] && d.beneficiaries[p.key]?.name === p.name.trim();
          return (
            <div key={p.key} className="grid items-start gap-4 sm:grid-cols-2">
              <TravelerName
                label={
                  l("Nom complet ou matricule", "Full name or employee number") + " " + (i + 1)
                }
                value={p.name}
                onChange={(name) =>
                  setPeople((rows) =>
                    rows.map((row) => (row.key === p.key ? { ...row, name } : row)),
                  )
                }
              />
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
              {!request && (
                <p className="-mt-3 text-xs text-muted-foreground sm:col-start-2">
                  {l("Non conservé dans le brouillon.", "Excluded from drafts.")}
                </p>
              )}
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
          className="h-11 border-dashed font-semibold text-primary"
          onClick={() => setPeople([...people, { key: serial.current++, name: "" }])}
        >
          {l("+ Ajouter un bénéficiaire", "+ Add beneficiary")}
        </Button>
        <h3 className="border-t pt-5 font-semibold">{l("Trajet", "Itinerary")}</h3>
        <fieldset className="flex flex-wrap gap-3">
          <legend className="sr-only">{l("Type de voyage", "Trip type")}</legend>
          {[false, true].map((round) => (
            <label
              key={String(round)}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary sm:px-4"
            >
              <input
                type="radio"
                className="size-4 accent-primary"
                name="tripType"
                value={round ? "round_trip" : "one_way"}
                checked={roundTrip === round}
                onChange={() => setRoundTrip(round)}
              />
              {round ? l("Aller-retour", "Round trip") : l("Aller simple", "One way")}
            </label>
          ))}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <AirportCity
            label={l("Départ de", "Departing from")}
            name="origin"
            initial={d?.origin}
            className={field}
          />
          <AirportCity
            label={l("Arrivée", "Arrival")}
            name="destination"
            initial={d?.destination}
            className={field}
          />
          <label>
            {l("Date de départ", "Departure date")}
            <input
              className={field}
              type="date"
              required
              name="start"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              min={new Date().toISOString().slice(0, 10)}
            />
          </label>
          {roundTrip && (
            <label>
              {l("Date de retour (obligatoire)", "Return date (required)")}
              <input
                className={field}
                name="end"
                required
                type="date"
                min={start}
                defaultValue={d?.end}
              />
            </label>
          )}
        </div>
        <h3 className="border-t pt-5 font-semibold">{l("Détails", "Details")}</h3>
        <div className="grid gap-4">
          <label>
            {l("Motif", "Reason")}
            <select name="reason" className={field} required defaultValue={d?.reason ?? ""}>
              <option value="">{l("Choisir un motif", "Select a reason")}</option>
              {reasons.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            {l("Commentaires (facultatif)", "Comments (optional)")}
            <textarea
              rows={3}
              className={field}
              name="comment"
              maxLength={500}
              defaultValue={d?.comment}
            />
          </label>
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {request ? (
        <Button type="submit" disabled={busy}>
          {l("Corriger et renvoyer au supérieur", "Revise and resubmit")}
        </Button>
      ) : (
        <DraftTools kind="travel" existing={!!draft}>
          <Button type="submit" disabled={busy}>
            {l("Soumettre la demande", "Submit request")}
          </Button>
        </DraftTools>
      )}
    </form>
  );
}

function TravelerName({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (name: string) => void;
}) {
  const fr = useI18n().lang === "fr";
  const id = useId();
  const [query, search] = useState("");
  const [matches, setMatches] = useState<string[]>([]);
  const [active, highlight] = useState(-1);
  const [status, report] = useState<"empty" | "error" | "denied" | null>(null);
  function reset(q = "") {
    if (q && q === query) return;
    search(q);
    setMatches([]);
    highlight(-1);
    report(null);
  }
  function select(name: string) {
    onChange(name);
    reset();
  }
  useEffect(() => {
    if (query.length < 2 || query.length > 100) return;
    let valid = true;
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase.rpc("travel_employee_names", { term: query });
        if (!valid) return;
        if (error?.code === "42501") {
          report("denied");
          return;
        }
        if (error) throw error;
        setMatches(data ?? []);
        if (!data?.length) report("empty");
      } catch {
        if (valid) report("error");
      }
    }, 250);
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [query]);
  return (
    <div className="relative">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name="people"
        role="combobox"
        aria-autocomplete="list"
        autoComplete="off"
        aria-expanded={!!matches.length}
        aria-controls={id + "-list"}
        aria-activedescendant={active >= 0 ? id + "-" + active : undefined}
        placeholder={fr ? "Nom, prénom ou matricule complet" : "Name or full employee number"}
        required
        maxLength={200}
        className={field}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          reset(e.target.value.trim());
        }}
        onFocus={() => reset(value.trim())}
        onBlur={() => reset()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            reset();
            return;
          }
          if (!matches.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            highlight(
              e.key === "ArrowDown"
                ? (active + 1) % matches.length
                : active <= 0
                  ? matches.length - 1
                  : active - 1,
            );
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            select(matches[active]!);
          }
        }}
      />
      <ul
        id={id + "-list"}
        hidden={!matches.length}
        role="listbox"
        aria-label={fr ? "Salariés" : "Employees"}
        className="absolute z-30 w-full rounded-md border bg-popover text-popover-foreground shadow-md"
      >
        {matches.map((name, i) => (
          <li
            key={name}
            id={id + "-" + i}
            role="option"
            aria-selected={active === i}
            className="cursor-pointer px-3 py-2 hover:bg-accent aria-selected:bg-accent"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => select(name)}
          >
            {name}
          </li>
        ))}
      </ul>
      <span role="status" className="text-xs text-muted-foreground">
        {status === "empty"
          ? fr
            ? "Aucun salarié trouvé. Saisie libre possible."
            : "No employee found. You can enter a name manually."
          : status === "denied"
            ? fr
              ? "Accès à l’annuaire refusé. Vérifiez votre session et le rattachement à une fiche active avec les RH."
              : "Directory access denied. Check your session and active employee link with HR."
            : status === "error"
              ? fr
                ? "Annuaire indisponible. Saisie libre possible."
                : "Directory unavailable. You can enter a name manually."
              : null}
      </span>
    </div>
  );
}
