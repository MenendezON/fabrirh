import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { useI18n } from "@/lib/i18n";
import { PageHeader } from "@/components/app-shell";
import { FormRow, SelectInput } from "@/components/employees/common";
import { ExportButtons } from "@/components/export-buttons";
import { fullName } from "@/lib/employees";
import type { ExportTable } from "@/lib/table-export";
import { descendantIds, orgUnitsQuery, sitesQuery, type OrgUnit } from "@/lib/referentials";

export type FollowupSearch = { site?: string | undefined; unit?: string | undefined };

const UUID = /^[0-9a-f-]{36}$/i;

export function parseFollowupSearch(raw: Record<string, unknown>): FollowupSearch {
  const out: FollowupSearch = {};
  if (typeof raw["site"] === "string" && UUID.test(raw["site"])) out.site = raw["site"];
  if (typeof raw["unit"] === "string" && UUID.test(raw["unit"])) out.unit = raw["unit"];
  return out;
}

export function withField(
  search: FollowupSearch,
  key: keyof FollowupSearch,
  value: string,
): FollowupSearch {
  const { [key]: _removed, ...rest } = search;
  return value ? { ...rest, [key]: value } : rest;
}

/** Filtre par site (principal) et par unité (sous-unités comprises). */
export function matchesFollowup(
  row: { primary_site_id: string | null; org_unit_id: string | null },
  search: FollowupSearch,
  units: OrgUnit[],
): boolean {
  if (search.site && row.primary_site_id !== search.site) return false;
  if (search.unit) {
    if (!row.org_unit_id) return false;
    if (!descendantIds(units, search.unit).has(row.org_unit_id)) return false;
  }
  return true;
}

const TABS = [
  { to: "/contrats/echeances", label: "fol.tab.upcoming" },
  { to: "/contrats/retraites", label: "fol.tab.retire" },
  { to: "/contrats/a-regulariser", label: "fol.tab.regularize" },
] as const;

export function FollowupShell({
  title,
  description,
  search,
  onSearch,
  count,
  exportTable = null,
  children,
}: {
  title: string;
  description: string;
  search: FollowupSearch;
  onSearch: (next: FollowupSearch) => void;
  count: number | null;
  /** Liste exportable (CSV / Excel) : les lignes affichées, filtres appliqués. */
  exportTable?: ExportTable | null;
  children: ReactNode;
}) {
  const { t, tn } = useI18n();
  const { data: sites = [] } = useQuery(sitesQuery);
  const { data: units = [] } = useQuery(orgUnitsQuery);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow={t("fol.eyebrow")} title={title} description={description} />
      <nav aria-label={t("fol.nav")} className="mb-6 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            search={search}
            className="rounded-md border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted"
            activeProps={{
              className: "border-primary bg-primary text-primary-foreground hover:bg-primary",
            }}
          >
            {t(tab.label)}
          </Link>
        ))}
      </nav>
      <div className="mb-6 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
        <FormRow label={t("emp.site")}>
          <SelectInput
            value={search.site ?? ""}
            onChange={(v) => onSearch(withField(search, "site", v))}
            emptyLabel={t("emp.allSites")}
            options={sites
              .filter((s) => !s.archived_at)
              .map((s) => ({ value: s.id, label: s.name }))}
          />
        </FormRow>
        <FormRow label={t("emp.unit")}>
          <SelectInput
            value={search.unit ?? ""}
            onChange={(v) => onSearch(withField(search, "unit", v))}
            emptyLabel={t("emp.allUnits")}
            options={units
              .filter((u) => !u.archived_at)
              .sort((a, b) => a.name.localeCompare(b.name, "fr"))
              .map((u) => ({ value: u.id, label: u.name }))}
          />
        </FormRow>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {count === null ? t("common.loading") : tn("fol.results", count)}
          </p>
          <ExportButtons table={exportTable} />
        </div>
      </div>
      {children}
    </div>
  );
}

export function PersonCell({
  row,
}: {
  row: {
    employee_id: string;
    matricule: string | null;
    first_names: string | null;
    last_name: string | null;
  };
}) {
  return (
    <Link
      to="/employes/$employeeId"
      params={{ employeeId: row.employee_id }}
      search={{ onglet: "contrats" }}
      className="font-medium hover:underline"
    >
      {fullName(row)}
      {row.matricule && (
        <span className="ml-2 text-xs font-normal text-muted-foreground">{row.matricule}</span>
      )}
    </Link>
  );
}

export function FollowupTable({
  headers,
  empty,
  rows,
}: {
  headers: string[];
  empty: string;
  rows: ReactNode[][] | null;
}) {
  const { t } = useI18n();
  if (rows === null) return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  if (rows.length === 0)
    return (
      <p className="rounded-lg border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
        {empty}
      </p>
    );
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((cells, i) => (
            <tr key={i}>
              {cells.map((c, j) => (
                <td key={j} className="px-4 py-3 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
