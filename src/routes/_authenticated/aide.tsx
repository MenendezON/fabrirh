import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { MarkdownLite } from "@/lib/markdown-lite";
import guide from "../../../docs/guide-utilisation.md?raw";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/aide")({
  head: () => ({
    meta: [
      { title: "Guide d'utilisation — Fabri RH" },
      { name: "description", content: "Guide d'utilisation de l'outil de gestion du personnel." },
    ],
  }),
  component: GuidePage,
});

function GuidePage() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader
        eyebrow={t("nav.group.help")}
        title={t("nav.guide")}
        description={t("ai.1")}
        actions={
          <Button variant="outline" onClick={() => window.print()}>
            {t("ai.2")}
          </Button>
        }
      />
      <MarkdownLite source={guide.replace(/^# .*\n/, "")} />
    </>
  );
}
