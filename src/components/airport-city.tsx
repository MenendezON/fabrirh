import { useId, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
type City = { country: string; name: string; codes: string[]; key: string; region: string };
const lists = new Map<string, City[]>();
async function directory(lang: string) {
  const { default: raw } = await import("../data/airport-cities.txt?raw");
  const cached = lists.get(lang);
  if (cached) return cached;
  const names = new Intl.DisplayNames([lang], { type: "region" });
  const sort = new Intl.Collator(lang);
  const regions = new Map<string, string>();
  const rows = raw
    .trimEnd()
    .split("\n")
    .map((line) => {
      const [iso = "", name = "", ...codes] = line.split("\t");
      if (!regions.has(iso)) regions.set(iso, names.of(iso) ?? iso);
      const country = regions.get(iso)!;
      return { country, name, codes, key: fold(name), region: fold(country) };
    });
  rows.sort((a, b) => sort.compare(a.country, b.country) || sort.compare(a.name, b.name));
  lists.set(lang, rows);
  return rows;
}

export function AirportCity({
  name,
  label,
  initial,
  className,
}: {
  name: string;
  label: string;
  initial: string | undefined;
  className: string;
}) {
  const { lang } = useI18n();
  const fr = lang === "fr";
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<City[]>();
  const [failed, fail] = useState(false);
  const [open, show] = useState(false);
  const [query, search] = useState("");
  const [limit, expand] = useState(60);
  const [active, highlight] = useState(-1);
  function refresh(value: string) {
    show(true);
    search(fold(value));
    expand(60);
    highlight(-1);
    if (menu.current) menu.current.scrollTop = 0;
  }
  function choose(city: City) {
    input.current!.value = city.name + " — " + city.country;
    input.current!.dispatchEvent(new Event("change", { bubbles: true }));
    show(false);
  }
  const code = query.toUpperCase();
  const matches =
    !open || !rows
      ? []
      : !query
        ? rows
        : rows.filter(
            (c) =>
              c.key.includes(query) ||
              c.region.includes(query) ||
              (code.length === 3 && c.codes.includes(code)),
          );
  if (query.length === 3 && open) {
    const country = matches.find((c) => c.codes.includes(code))?.country;
    if (country) {
      const rank = (c: City) => (c.country !== country ? 2 : c.codes.includes(code) ? 0 : 1);
      matches.sort((a, b) => rank(a) - rank(b));
    }
  }
  const visible = matches.slice(0, limit);
  return (
    <div className="relative">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={input}
        className={className}
        name={name}
        required
        defaultValue={initial}
        maxLength={500}
        placeholder={fr ? "Ville, pays ou code IATA" : "City, country or IATA code"}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={id + "-list"}
        aria-expanded={open}
        aria-activedescendant={open && active >= 0 ? id + "-" + active : undefined}
        onFocus={(e) => {
          refresh("");
          e.target.select();
          fail(false);
          void directory(lang)
            .then(setRows)
            .catch(() => fail(true));
        }}
        onClick={() => {
          if (!open) refresh("");
        }}
        onBlur={() => show(false)}
        onChange={(e) => refresh(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            show(false);
            return;
          }
          if (e.key === "Enter" && open && visible[active]) {
            e.preventDefault();
            choose(visible[active]!);
            return;
          }
          if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
          e.preventDefault();
          if (!open) {
            refresh("");
            return;
          }
          if (!matches.length) return;
          const next = Math.max(
            0,
            Math.min(matches.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)),
          );
          if (next >= limit) expand(limit + 60);
          highlight(next);
          requestAnimationFrame(() =>
            document.getElementById(id + "-" + next)?.scrollIntoView?.({ block: "nearest" }),
          );
        }}
      />
      <div
        ref={menu}
        id={id + "-list"}
        hidden={!open}
        role="listbox"
        aria-label={(fr ? "Villes · " : "Cities · ") + label}
        className="absolute z-40 mt-1 max-h-64 w-full overflow-auto overscroll-contain rounded-md border bg-popover shadow-md"
        onMouseDown={(e) => e.preventDefault()}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80 && limit < matches.length)
            expand(limit + 60);
        }}
      >
        {!visible.length && (
          <p className="p-3 text-sm">
            {failed
              ? fr
                ? "Liste indisponible. Saisissez la ville."
                : "List unavailable. Type the city."
              : !rows
                ? fr
                  ? "Chargement…"
                  : "Loading…"
                : fr
                  ? "Aucun résultat. Saisie libre possible."
                  : "No matches. You can enter a city manually."}
          </p>
        )}
        {visible.map((c, i) => (
          <div key={c.country + "-" + c.name}>
            {visible[i - 1]?.country !== c.country && (
              <div aria-hidden className="bg-muted px-3 py-1 text-xs font-semibold">
                {c.country}
              </div>
            )}
            <div
              id={id + "-" + i}
              role="option"
              aria-label={[c.name, c.country, ...c.codes].join(", ")}
              aria-selected={active === i}
              className="flex cursor-pointer justify-between gap-2 px-3 py-2 hover:bg-accent aria-selected:bg-accent"
              onClick={() => choose(c)}
            >
              {c.name}
              <span className="text-xs text-muted-foreground">{c.codes.join(" · ")}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
