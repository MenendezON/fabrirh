import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import {
  FollowupShell,
  FollowupTable,
  matchesFollowup,
  parseFollowupSearch,
  PersonCell,
} from "@/components/contracts/followup";
import { Badge } from "@/components/ui/badge";
import { remainingLabel, retirementQuery } from "@/lib/contracts";
import { todayIso } from "@/lib/employee-schemas";
import { fullName } from "@/lib/employees";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import type { ExportTable } from "@/lib/table-export";
import { orgUnitsQuery, sitesQuery } from "@/lib/referentials";
import { settingsQuery } from "@/lib/settings";

const TITLE = "Suivi des retraites";
const DESCRIPTION =
  "Employés en poste triés par temps restant avant le départ à la retraite. Une alerte s'affiche dans le délai de notification d'un CDI.";

export const Route = createFileRoute("/_authenticated/contrats/retraites")({
  validateSearch: parseFollowupSearch,
  head: () => ({
    meta: [
      { title: `${TITLE} — Fabri RH` },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RetirementPage,
});

function RetirementPage() {
  const { t } = useI18n();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = todayIso();
  const { data: settings } = useQuery(settingsQuery);
  const noticeRaw = settings?.find((s) => s.key === "notice_days_cdi")?.value;
  const noticeDays = typeof noticeRaw === "number" ? noticeRaw : 60;
  const { data: all, error } = useQuery({
    ...retirementQuery(today, noticeDays),
    enabled: settings !== undefined,
  });
  const { data: units = [] } = useQuery(orgUnitsQuery);
  const { data: sites = [] } = useQuery(sitesQuery);

  const rows = all?.filter((r) => matchesFollowup(r, search, units)) ?? null;
  const siteName = (id: string | null) => sites.find((s) => s.id === id)?.name ?? "—";
  const unitName = (id: string | null) => units.find((u) => u.id === id)?.name ?? "—";

  const exportTable: ExportTable | null = rows && {
    name: "retraites",
    headers: [
      t("fol.matricule"),
      t("fol.employee"),
      t("fol.birth"),
      t("fol.retireOn"),
      t("fol.daysLeft"),
      t("fol.alert"),
      t("fol.site"),
      t("fol.unit"),
    ],
    rows: rows.map((r) => [
      r.matricule,
      fullName(r),
      formatDate(r.birth_date),
      formatDate(r.retirement_date),
      r.days_remaining,
      r.alert
        ? r.days_remaining < 0
          ? t("fol.overAge")
          : t("fol.lessThan", { n: noticeDays })
        : null,
      siteName(r.primary_site_id),
      unitName(r.org_unit_id),
    ]),
  };

  return (
    <FollowupShell
      title={t("fol.tab.retire")}
      description={t("fol.retire.desc")}
      search={search}
      onSearch={(next) => navigate({ search: next, replace: true })}
      count={rows?.length ?? null}
      exportTable={exportTable}
    >
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {t("fol.retire.loadError")}
        </p>
      ) : (
        <FollowupTable
          headers={[
            t("fol.employee"),
            t("fol.birth"),
            t("fol.retireOn"),
            t("fol.timeLeft"),
            t("fol.site"),
            t("fol.unit"),
          ]}
          empty={t("fol.retire.empty")}
          rows={
            rows?.map((r) => [
              <PersonCell key="p" row={r} />,
              formatDate(r.birth_date),
              formatDate(r.retirement_date),
              <span key="d" className="flex flex-wrap items-center gap-2">
                {remainingLabel(r.days_remaining)}
                {r.alert && (
                  <Badge variant="destructive">
                    {r.days_remaining < 0 ? t("fol.overAge") : t("fol.lessThan", { n: noticeDays })}
                  </Badge>
                )}
              </span>,
              siteName(r.primary_site_id),
              unitName(r.org_unit_id),
            ]) ?? null
          }
        />
      )}
    </FollowupShell>
  );
}
