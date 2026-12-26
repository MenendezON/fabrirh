import { descendantIds, type OrgUnit } from "@/lib/referentials";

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
