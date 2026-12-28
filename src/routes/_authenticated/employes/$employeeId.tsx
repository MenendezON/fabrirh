import { Records } from "@/hcm/workspace";
import { Departures } from "@/hcm/departures";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArrowLeft, Lock, RotateCcw } from "lucide-react";

import { AccessButton } from "@/components/employees/access-button";
import { AssignmentTab } from "@/components/employees/assignment-tab";
import { CompensationTab } from "@/components/employees/compensation-tab";
import { Empty, Section } from "@/components/employees/common";
import { ContractsTab } from "@/components/employees/contracts-tab";
import { DocumentsTab } from "@/components/employees/documents-tab";
import type { FicheContext } from "@/components/employees/fiche-context";
import { HistoryTab } from "@/components/employees/history-tab";
import { IdentityTab, SensitiveSection } from "@/components/employees/identity-tab";
import { ReviewsTab } from "@/components/employees/reviews-tab";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import type { ContractType } from "@/lib/employee-schemas";
import {
  employeeKey,
  employeeQuery,
  fullName,
  initials,
  isFicheTab,
  type FicheTab,
} from "@/lib/employees";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { usePermissions } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/roles";
import { dbErrorMessage } from "@/lib/referentials";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/_authenticated/employes/$employeeId")({
  validateSearch: (raw: Record<string, unknown>): { onglet?: FicheTab } =>
    isFicheTab(raw["onglet"]) && raw["onglet"] !== "identite" ? { onglet: raw["onglet"] } : {},
  head: () => ({
    meta: [
      { title: "Fiche employé — Fabri RH" },
      { name: "description", content: "Fiche détaillée d'un employé." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FichePage,
});

function FichePage() {
  const { t } = useI18n();
  const { employeeId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { can, ready } = usePermissions();
  const { data: user } = useCurrentUser();
  const [confirmArchive, setConfirmArchive] = useState(false);

  const valid = UUID.test(employeeId);
  const { data, isLoading, error } = useQuery({
    ...employeeQuery(employeeId),
    enabled: valid && ready,
  });

  const archive = useMutation({
    mutationFn: async (archived: boolean) => {
      const { error: err } = await supabase
        .from("employees")
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq("id", employeeId);
      if (err) throw err;
      return archived;
    },
    onSuccess: (archived) => {
      toast.success(archived ? t("fiche.archived") : t("fiche.restored"));
      queryClient.invalidateQueries({ queryKey: employeeKey(employeeId) });
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      setConfirmArchive(false);
    },
    onError: (e) => toast.error(dbErrorMessage(e)),
  });

  const back = (
    <Link
      to="/employes"
      className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" /> {t("fiche.backToList")}
    </Link>
  );

  if (!valid || (data && !data.record) || (!isLoading && !data && !error && ready)) {
    return (
      <div className="mx-auto max-w-5xl">
        {back}
        <p className="rounded-lg border bg-card px-5 py-12 text-center text-muted-foreground">
          {t("fiche.notFound")}
        </p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="mx-auto max-w-5xl">
        {back}
        <p className="rounded-lg border bg-card px-5 py-12 text-center text-destructive">
          {t("fiche.loadError")}
        </p>
      </div>
    );
  }
  if (isLoading || !data || !data.record) {
    return (
      <div className="mx-auto max-w-5xl">
        {back}
        <p className="py-12 text-center text-muted-foreground">{t("common.loading")}</p>
      </div>
    );
  }

  const { record, current, metrics } = data;
  const ctx: FicheContext = {
    id: employeeId,
    record,
    current,
    metrics,
    can,
    userId: user?.id ?? null,
  };
  const tab: FicheTab = search.onglet ?? "identite";
  const canArchive = can("employees", "archive");
  const archived = !!record.archived_at;
  const exited = current?.is_active === false;

  return (
    <div className="mx-auto max-w-5xl">
      {back}
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          <span
            className="grid size-14 shrink-0 place-items-center rounded-full bg-secondary text-lg font-bold text-secondary-foreground"
            aria-hidden
          >
            {initials(record)}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold leading-tight">{fullName(record)}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              <span className="font-mono">{record.matricule}</span>
              {current?.job_title_name && ` · ${current.job_title_name}`}
              {current?.org_unit_name && ` · ${current.org_unit_name}`}
              {current?.primary_site_name && ` · ${current.primary_site_name}`}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-2">
              {archived ? (
                <Badge variant="outline">{t("emp.statusArchived")}</Badge>
              ) : exited ? (
                <Badge variant="secondary">
                  {current?.exit_date
                    ? t("emp.statusLeftOn", { date: formatDate(current.exit_date) })
                    : t("emp.statusLeft")}
                </Badge>
              ) : (
                <Badge>{t("emp.active")}</Badge>
              )}
              {current?.contract_type && (
                <Badge variant="secondary">
                  {t(`contract.${current.contract_type as ContractType}`)}
                </Badge>
              )}
              {current?.status && <Badge variant="outline">{t(`status.${current.status}`)}</Badge>}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AccessButton employeeId={employeeId} />
          {canArchive && (
            <Button
              variant="outline"
              size="sm"
              disabled={archive.isPending}
              onClick={() => (archived ? archive.mutate(false) : setConfirmArchive(true))}
            >
              {archived ? <RotateCcw /> : <Archive />}{" "}
              {archived ? t("fiche.restoreBtn") : t("fiche.archiveBtn")}
            </Button>
          )}
        </div>
      </header>

      <Tabs
        value={tab}
        onValueChange={(v) =>
          isFicheTab(v) &&
          navigate({ search: v === "identite" ? {} : { onglet: v }, replace: true })
        }
      >
        <TabsList className="mb-6 h-auto flex-wrap justify-start">
          <TabsTrigger value="identite">{t("fiche.tab.identity")}</TabsTrigger>
          {can("sensitive_data", "view") && (
            <>
              <TabsTrigger value="famille">{t("fiche.tab.family")}</TabsTrigger>
              <TabsTrigger value="administration">{t("fiche.tab.admin")}</TabsTrigger>
            </>
          )}
          <TabsTrigger value="poste">{t("fiche.tab.assignment")}</TabsTrigger>
          <TabsTrigger value="contrats">{t("fiche.tab.contracts")}</TabsTrigger>
          <TabsTrigger value="remuneration">{t("fiche.tab.compensation")}</TabsTrigger>
          <TabsTrigger value="documents">{t("fiche.tab.documents")}</TabsTrigger>
          {can("reviews", "view") && (
            <TabsTrigger value="appreciations">{t("fiche.tab.reviews")}</TabsTrigger>
          )}
          <TabsTrigger value="historique">{t("fiche.tab.history")}</TabsTrigger>
        </TabsList>
        <TabsContent value="identite">
          <IdentityTab ctx={ctx} includeSensitive={false} />
        </TabsContent>
        <TabsContent value="famille">
          {can("sensitive_data", "view") && (
            <>
              <SensitiveSection ctx={ctx} mode="contact" />
              {!archived && <Records area="family" employee={employeeId} />}
            </>
          )}
        </TabsContent>
        <TabsContent value="administration">
          {can("sensitive_data", "view") && (
            <>
              <SensitiveSection ctx={ctx} mode="document" />
              {!archived && <Records area="administration" employee={employeeId} />}
            </>
          )}
        </TabsContent>
        <TabsContent value="poste">
          <>
            <AssignmentTab ctx={ctx} />
            {!archived && <Records area="assignment" employee={employeeId} />}
          </>
        </TabsContent>
        <TabsContent value="contrats">
          <>
            <ContractsTab ctx={ctx} />
            {!archived && <Records area="contracts" employee={employeeId} />}
            <Departures employee={employeeId} active={!archived && !exited} />
          </>
        </TabsContent>
        <TabsContent value="remuneration">
          {can("compensation", "view") ? (
            <>
              <CompensationTab ctx={ctx} />
              {!archived && <Records area="bank" employee={employeeId} />}
            </>
          ) : (
            <NoAccess title={t("fiche.tab.compensation")} />
          )}
        </TabsContent>
        <TabsContent value="documents">
          {can("documents", "view") || can("confidential_documents", "view") ? (
            <>
              <DocumentsTab ctx={ctx} />
              {!archived && <Records area="documents" employee={employeeId} />}
            </>
          ) : (
            <NoAccess title={t("fiche.tab.documents")} />
          )}
        </TabsContent>
        <TabsContent value="appreciations">
          {can("reviews", "view") ? (
            <ReviewsTab ctx={ctx} />
          ) : (
            <NoAccess title={t("fiche.tab.reviews")} />
          )}
        </TabsContent>
        <TabsContent value="historique">
          {can("audit", "view") ? (
            <>
              <HistoryTab ctx={ctx} />
              {!archived && <Records area="history" employee={employeeId} />}
            </>
          ) : (
            <NoAccess title={t("fiche.historyTitle")} />
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={confirmArchive} onOpenChange={setConfirmArchive}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("fiche.archiveQ")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("fiche.archiveText", { name: fullName(record) })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => archive.mutate(true)}>
              {t("common.archive")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function NoAccess({ title }: { title: string }) {
  const { t } = useI18n();
  return (
    <Section title={title}>
      <Empty>
        <span className="inline-flex items-center gap-2">
          <Lock className="size-4" /> {t("fiche.noTabAccess")}
        </span>
      </Empty>
    </Section>
  );
}
