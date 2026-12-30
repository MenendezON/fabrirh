import { OvertimeSettings } from "@/components/overtime";
import { Records } from "@/hcm/workspace";
import { createFileRoute } from "@tanstack/react-router";

import { PageHeader, RequireRole } from "@/components/app-shell";
import { BusinessSettingsPanel } from "@/components/settings/business-settings-panel";
import { CategoriesPanel } from "@/components/settings/categories-panel";
import { DocumentTypesPanel } from "@/components/settings/document-types-panel";
import { ExitReasonsPanel } from "@/components/settings/exit-reasons-panel";
import { HistoryPanel } from "@/components/settings/history-panel";
import { JobTitlesPanel } from "@/components/settings/job-titles-panel";
import { NotificationRecipientsPanel } from "@/components/settings/notification-recipients-panel";
import { OrgTreePanel } from "@/components/settings/org-tree-panel";
import { SitesPanel } from "@/components/settings/sites-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermissions } from "@/lib/permissions";
import type { AppRole } from "@/lib/roles";
import { useI18n, trText } from "@/lib/i18n";

const SETTINGS_ROLES: AppRole[] = ["admin_it", "drh"];

const DESCRIPTION =
  "Sites, organisation, postes, catégories, motifs de sortie, types de documents et règles de gestion.";

export const Route = createFileRoute("/_authenticated/parametres")({
  head: () => ({
    meta: [
      { title: "Paramètres RH — Fabri RH" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Paramètres RH — Fabri RH" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  return (
    <RequireRole
      roles={SETTINGS_ROLES}
      message={trText("Cette page est réservée à l'administrateur IT et au DRH.")}
    >
      <SettingsContent />
    </RequireRole>
  );
}

function SettingsContent() {
  const { t } = useI18n();
  const { can } = usePermissions();

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow={t("parametres.1")}
        title={t("nav.hrSettings")}
        description={trText(DESCRIPTION)}
      />
      <Tabs defaultValue="sites">
        <TabsList className="mb-6 h-auto flex-wrap justify-start">
          <TabsTrigger value="sites">{t("parametres.2")}</TabsTrigger>
          <TabsTrigger value="organisation">{t("parametres.3")}</TabsTrigger>
          <TabsTrigger value="postes">{t("parametres.4")}</TabsTrigger>
          <TabsTrigger value="categories">{t("parametres.5")}</TabsTrigger>
          <TabsTrigger value="motifs">{t("parametres.6")}</TabsTrigger>
          <TabsTrigger value="documents">{t("fiche.tab.documents")}</TabsTrigger>
          <TabsTrigger value="regles">{t("parametres.7")}</TabsTrigger>
          <TabsTrigger value="alertes">{t("parametres.8")}</TabsTrigger>
          {can("audit", "view") && (
            <TabsTrigger value="historique">{t("fiche.tab.history")}</TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="sites">
          <SitesPanel />
        </TabsContent>
        <TabsContent value="organisation">
          <OrgTreePanel />
        </TabsContent>
        <TabsContent value="postes">
          <JobTitlesPanel />
        </TabsContent>
        <TabsContent value="categories">
          <CategoriesPanel />
        </TabsContent>
        <TabsContent value="motifs">
          <ExitReasonsPanel />
        </TabsContent>
        <TabsContent value="documents">
          <Records area="requirements" />
          <DocumentTypesPanel />
        </TabsContent>
        <TabsContent value="regles">
          <Records area="templates" />
          <BusinessSettingsPanel />
          <OvertimeSettings />
        </TabsContent>
        <TabsContent value="alertes">
          <NotificationRecipientsPanel />
        </TabsContent>
        {can("audit", "view") && (
          <TabsContent value="historique">
            <HistoryPanel />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
