import { managedReasons } from "@/hcm/model";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, LogOut, Plus } from "lucide-react";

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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  computeContractEnd,
  CONTRACT_LABELS,
  CONTRACT_TYPES,
  contractSchema,
  exitSchema,
  todayIso,
  type ContractForm,
  type ContractType,
  type ExitForm,
} from "@/lib/employee-schemas";
import {
  canFollowUp,
  overlapMessage,
  probationEnd,
  probationLabel,
  suggestedStart,
  type ContractMode,
} from "@/lib/contracts";
import {
  employeeKey,
  formatSeniority,
  type ContractRecord,
  type ExitDetailRow,
} from "@/lib/employees";
import { formatDate } from "@/lib/format";
import { exitReasonsQuery } from "@/lib/referentials";
import { settingsQuery } from "@/lib/settings";
import {
  Empty,
  FormRow,
  InfoGrid,
  Section,
  SelectInput,
  SubmitButton,
  useEmployeeMutation,
} from "./common";
import { ContractPreviewDialog } from "./contract-preview";
import type { FicheContext } from "./fiche-context";
import { tr, useI18n } from "@/lib/i18n";

export function ContractsTab({ ctx }: { ctx: FicheContext }) {
  return (
    <div className="space-y-6">
      <SituationSection ctx={ctx} />
      <ContractsSection ctx={ctx} />
      <ExitsSection ctx={ctx} />
    </div>
  );
}

function SituationSection({ ctx }: { ctx: FicheContext }) {
  const { t, tn } = useI18n();
  const { data: alert } = useQuery({
    queryKey: [...employeeKey(ctx.id), "alert"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("v_contract_alerts")
        .select("days_remaining, to_notify, to_regularize, reference_date, contract_type")
        .eq("employee_id", ctx.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const m = ctx.metrics;
  const refLabel = alert?.contract_type === "cdi" ? t("ctt.retire") : t("ctt.endContract");

  return (
    <Section title={t("ctt.1")} description={t("ctt.2")}>
      {(alert?.to_regularize || alert?.to_notify) && (
        <p
          role="status"
          className={`border-b px-5 py-3 text-sm font-medium ${alert.to_regularize ? "bg-destructive/10 text-destructive" : "bg-warning/15 text-foreground"}`}
        >
          {alert.to_regularize
            ? t("ctt.expired")
            : tn("ctt.soon", alert.days_remaining ?? 0, {
                ref: refLabel,
                date: alert.reference_date ? formatDate(alert.reference_date) : "—",
              })}
        </p>
      )}
      <InfoGrid
        items={[
          { label: t("ctt.3"), value: m?.hire_date ? formatDate(m.hire_date) : null },
          { label: t("emp.seniority"), value: formatSeniority(m?.seniority_months) },
          {
            label: t("ctt.4"),
            value: m?.age_years != null ? t("ctt.ageYears", { n: m.age_years }) : null,
          },
          {
            label: t("ctt.5"),
            value: m?.retirement_date ? formatDate(m.retirement_date) : null,
          },
        ]}
      />
    </Section>
  );
}

type ContractDialog = { mode: ContractMode; previous: ContractRecord | null };

const MODE_TITLES: Record<ContractMode, string> = {
  new: "Nouveau contrat",
  renewal: "Renouveler le contrat",
  conversion: "Passer en CDI",
};

function ContractsSection({ ctx }: { ctx: FicheContext }) {
  const { t } = useI18n();
  const [dialog, setDialog] = useState<ContractDialog | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const open = dialog !== null;
  const setOpen = (o: boolean) => {
    if (!o) setDialog(null);
  };
  const canView = ctx.can("contracts", "view");
  const canCreate = ctx.can("contracts", "create") && !ctx.record.archived_at;
  const { data: settings } = useQuery(settingsQuery);
  const maxRaw = settings?.find((s) => s.key === "fixed_term_max_months")?.value;
  const maxMonths = typeof maxRaw === "number" ? maxRaw : null;

  const { data: rows = [], isLoading } = useQuery({
    queryKey: [...employeeKey(ctx.id), "contracts"],
    enabled: canView,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contracts")
        .select("*")
        .eq("employee_id", ctx.id)
        .is("archived_at", null)
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const form = useForm<ContractForm>({
    resolver: zodResolver(contractSchema(maxMonths)),
    defaultValues: { type: "cdi", startDate: todayIso(), durationMonths: "", probationMonths: "" },
  });
  const { control, register, handleSubmit, reset, formState } = form;
  const errors = formState.errors;
  const [type, startDate, duration] = useWatch({
    control,
    name: ["type", "startDate", "durationMonths"],
  });
  const previewEnd =
    type !== "cdi" && /^\d+$/.test(duration)
      ? computeContractEnd(startDate, Number(duration))
      : null;

  const openDialog = (mode: ContractMode, previous: ContractRecord | null) => {
    const start = previous ? suggestedStart(previous, todayIso()) : todayIso();
    reset({
      type:
        mode === "conversion"
          ? "cdi"
          : mode === "renewal" && previous
            ? (previous.type as ContractType)
            : "cdi",
      startDate: start,
      durationMonths: "",
      probationMonths: "",
    });
    setDialog({ mode, previous });
  };

  const save = useEmployeeMutation(
    ctx.id,
    async (v: ContractForm) => {
      // La date de fin est calculée par la base à partir du début et de la durée.
      const { error } = await supabase.from("contracts").insert({
        employee_id: ctx.id,
        type: v.type,
        start_date: v.startDate,
        duration_months: v.type === "cdi" ? null : Number(v.durationMonths),
        probation_months: v.probationMonths === "" ? null : Number(v.probationMonths),
        previous_contract_id: dialog?.previous?.id ?? null,
      });
      if (error) throw error;
    },
    {
      success: t("ctt.6"),
      errorMessages: { "23P01": "Ce contrat chevauche un contrat existant de l'employé." },
      onDone: () => {
        setDialog(null);
        reset();
      },
    },
  );

  const renewProbation = useEmployeeMutation(
    ctx.id,
    async (contractId: string) => {
      const { error } = await supabase.rpc("renew_probation", { _contract_id: contractId });
      if (error) throw error;
    },
    { success: "Période d'essai renouvelée." },
  );

  const submit = (v: ContractForm) => {
    const conflict = overlapMessage(rows, {
      type: v.type,
      startDate: v.startDate,
      durationMonths: v.type === "cdi" ? null : Number(v.durationMonths),
    });
    if (conflict) {
      form.setError("startDate", { type: "validate", message: conflict });
      return;
    }
    save.mutate(v);
  };

  const endLabel = (c: (typeof rows)[number]) =>
    c.terminated_on
      ? t("ctt.terminatedOn", { date: formatDate(c.terminated_on) })
      : c.end_date
        ? formatDate(c.end_date)
        : "—";

  return (
    <Section
      title={t("nav.group.contracts")}
      description={t("ctt.7")}
      actions={
        canCreate ? (
          <Button size="sm" onClick={() => openDialog("new", null)}>
            <Plus /> {t("ctt.8")}
          </Button>
        ) : undefined
      }
    >
      {!canView ? (
        <Empty>{t("ctt.9")}</Empty>
      ) : isLoading ? (
        <Empty>{t("shell.loading")}</Empty>
      ) : rows.length === 0 ? (
        <Empty>{t("ctt.10")}</Empty>
      ) : (
        <div className="overflow-x-auto px-2 py-2">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t("ctt.11")}</th>
                <th className="px-3 py-2 font-medium">{t("ctt.12")}</th>
                <th className="px-3 py-2 font-medium">{t("ctt.13")}</th>
                <th className="px-3 py-2 font-medium">{t("ctt.14")}</th>
                <th className="px-3 py-2 font-medium">{t("ctt.15")}</th>
                {canCreate && (
                  <th className="px-3 py-2 font-medium">
                    <span className="sr-only">{t("common.actions")}</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2">
                    <Badge variant="secondary">{CONTRACT_LABELS[c.type as ContractType]}</Badge>
                    {ctx.current?.contract_id === c.id && (
                      <Badge className="ml-2">{t("ctt.16")}</Badge>
                    )}
                  </td>
                  <td className="px-3 py-2">{formatDate(c.start_date)}</td>
                  <td className="px-3 py-2">
                    {c.duration_months
                      ? t("ctt.months", { n: c.duration_months })
                      : t("ctt.indefinite")}
                  </td>
                  <td className="px-3 py-2">{endLabel(c)}</td>
                  <td className="px-3 py-2">
                    {c.probation_months ? (
                      <span className="flex flex-wrap items-center gap-2">
                        {probationLabel(c.start_date, c.probation_months, c.probation_renewed)}
                        {canCreate &&
                          ctx.current?.contract_id === c.id &&
                          !c.probation_renewed &&
                          probationEnd(c.start_date, c.probation_months, false) >= todayIso() && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={renewProbation.isPending}
                              onClick={() => renewProbation.mutate(c.id)}
                            >
                              Renouveler l'essai
                            </Button>
                          )}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {c.previous_contract_id
                      ? originLabel(
                          c,
                          rows.find((r) => r.id === c.previous_contract_id),
                        )
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {
                      <Button
                        size="sm"
                        variant="outline"
                        className="mr-2"
                        onClick={() => setPreviewId(c.id)}
                      >
                        <FileText /> Contrat
                      </Button>
                    }
                    {canCreate && ctx.current?.is_active !== false && canFollowUp(c, rows) && (
                      <span className="inline-flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openDialog("renewal", c)}
                        >
                          {t("ctt.17")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openDialog("conversion", c)}
                        >
                          {t("ctt.18")}
                        </Button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ContractPreviewDialog contractId={previewId} onClose={() => setPreviewId(null)} />
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog ? MODE_TITLES[dialog.mode] : "Nouveau contrat"}</DialogTitle>
          </DialogHeader>
          {dialog?.previous && (
            <p className="text-sm text-muted-foreground">
              Fait suite au contrat {CONTRACT_LABELS[dialog.previous.type as ContractType]} du{" "}
              {formatDate(dialog.previous.start_date)}. L'ancien contrat reste dans l'historique.
            </p>
          )}
          <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
            <FormRow label={t("emp.contractType")} error={errors.type?.message}>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <SelectInput
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v);
                      if (v === "cdi") form.setValue("durationMonths", "");
                    }}
                    options={CONTRACT_TYPES.filter(
                      (t) => dialog?.mode !== "conversion" || t === "cdi",
                    ).map((t) => ({ value: t, label: CONTRACT_LABELS[t] }))}
                  />
                )}
              />
            </FormRow>
            <FormRow label={t("ctt.19")} htmlFor="contract-start" error={errors.startDate?.message}>
              <Input
                id="contract-start"
                type="date"
                aria-invalid={!!errors.startDate}
                {...register("startDate")}
              />
            </FormRow>
            {type !== "cdi" && (
              <FormRow
                label={t("ctt.20")}
                htmlFor="contract-duration"
                error={errors.durationMonths?.message}
                hint={
                  previewEnd
                    ? t("ctt.plannedEnd", { date: formatDate(previewEnd) })
                    : maxMonths
                      ? t("ctt.maxDuration", { n: maxMonths })
                      : undefined
                }
              >
                <Input
                  id="contract-duration"
                  inputMode="numeric"
                  aria-invalid={!!errors.durationMonths}
                  placeholder={t("ctt.21")}
                  {...register("durationMonths")}
                />
              </FormRow>
            )}
            <FormRow
              label="Période d'essai"
              hint="1 ou 2 mois ; renouvelable une fois ensuite. La RH est alertée avant la fin."
            >
              <Controller
                control={control}
                name="probationMonths"
                render={({ field }) => (
                  <SelectInput
                    value={field.value}
                    onChange={field.onChange}
                    emptyLabel="Aucune"
                    options={[
                      { value: "1", label: "1 mois" },
                      { value: "2", label: "2 mois" },
                    ]}
                  />
                )}
              />
            </FormRow>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </Button>
              <SubmitButton pending={save.isPending} />
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Section>
  );
}

function originLabel(c: ContractRecord, previous: ContractRecord | undefined) {
  const from = previous ? tr("ctt.fromDate", { date: formatDate(previous.start_date) }) : "";
  if (c.type === "cdi" && previous && previous.type !== "cdi")
    return tr("ctt.conversion", { from });
  return tr("ctt.renewal", { from });
}

function ExitsSection({ ctx }: { ctx: FicheContext }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<ExitForm | null>(null);
  const canRecord =
    ctx.can("employees", "edit") && !ctx.record.archived_at && ctx.current?.is_active !== false;
  const { data: reasons = [] } = useQuery(exitReasonsQuery);
  // Un motif confidentiel ne se choisit (et ne s'affiche) qu'avec la permission sur les données sensibles.
  const canConfidential = ctx.can("sensitive_data", "edit");

  const { data: exits = [], isLoading } = useQuery({
    queryKey: [...employeeKey(ctx.id), "exits"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("v_exit_details")
        .select("*")
        .eq("employee_id", ctx.id)
        .is("archived_at", null)
        .order("exit_date", { ascending: false });
      if (error) throw error;
      return data as ExitDetailRow[];
    },
  });

  const form = useForm<ExitForm>({
    resolver: zodResolver(exitSchema(ctx.current?.contract_start ?? null)),
    defaultValues: { exitDate: todayIso(), reasonId: "", notes: "" },
  });
  const { control, register, handleSubmit, reset, formState } = form;
  const errors = formState.errors;

  const save = useEmployeeMutation(
    ctx.id,
    async (v: ExitForm) => {
      const { error } = await supabase.from("exits").insert({
        employee_id: ctx.id,
        exit_date: v.exitDate,
        reason_id: v.reasonId,
        notes: v.notes.trim() === "" ? null : v.notes.trim(),
      });
      if (error) throw error;
    },
    {
      success: t("ctt.22"),
      onDone: () => {
        setPending(null);
        setOpen(false);
        reset();
      },
    },
  );

  return (
    <Section
      title={t("ctt.23")}
      description={t("ctt.24")}
      actions={
        canRecord ? (
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            <LogOut /> {t("ctt.25")}
          </Button>
        ) : undefined
      }
    >
      {isLoading ? (
        <Empty>{t("shell.loading")}</Empty>
      ) : exits.length === 0 ? (
        <Empty>{t("ctt.26")}</Empty>
      ) : (
        <ul className="divide-y">
          {exits.map((x) => (
            <li key={x.id ?? ""} className="px-5 py-3 text-sm">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {x.exit_date ? formatDate(x.exit_date) : "—"} — {x.reason_name}
                {x.is_confidential && <Badge variant="secondary">{t("ctt.27")}</Badge>}
              </p>
              {x.notes && <p className="mt-1 text-muted-foreground">{x.notes}</p>}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ctt.25")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => setPending(v))} className="space-y-4" noValidate>
            <FormRow label={t("ctt.28")} htmlFor="exit-date" error={errors.exitDate?.message}>
              <Input
                id="exit-date"
                type="date"
                aria-invalid={!!errors.exitDate}
                {...register("exitDate")}
              />
            </FormRow>
            <FormRow label={t("ctt.29")} error={errors.reasonId?.message}>
              <Controller
                control={control}
                name="reasonId"
                render={({ field }) => (
                  <SelectInput
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("ctt.30")}
                    options={reasons
                      .filter(
                        (r) =>
                          !managedReasons.includes(r.name) &&
                          !r.archived_at &&
                          (!r.is_confidential || canConfidential),
                      )
                      .map((r) => ({ value: r.id, label: r.name }))}
                    invalid={!!errors.reasonId}
                  />
                )}
              />
            </FormRow>
            <FormRow label={t("ctt.31")} htmlFor="exit-notes" error={errors.notes?.message}>
              <Textarea id="exit-notes" rows={3} placeholder={t("ctt.32")} {...register("notes")} />
            </FormRow>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit">{t("ctt.33")}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={pending !== null} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ctt.34")}</AlertDialogTitle>
            <AlertDialogDescription>
              {pending ? `Le ${formatDate(pending.exitDate)}, ` : ""}le contrat et l'affectation en
              cours seront clôturés. Cette opération est tracée dans l'historique du dossier.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.back")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={save.isPending}
              onClick={() => pending && save.mutate(pending)}
            >
              {t("ctt.35")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
