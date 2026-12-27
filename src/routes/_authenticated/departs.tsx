import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app-shell";
import { Departures } from "@/hcm/departures";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/departs")({ component: DeparturePage });
function DeparturePage() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader
        eyebrow={t("nav.group.people")}
        title={t("departures.open")}
        description={t("departures.description")}
      />
      <Departures mode="desk" active />
    </>
  );
}
