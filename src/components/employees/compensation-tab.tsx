import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { compensationSchema, todayIso, type CompensationForm } from "@/lib/employee-schemas";
import { employeeKey, type CompensationRecord } from "@/lib/employees";
import { CONTRACT_LABELS, type ContractType } from "@/lib/employee-schemas";
import { formatDate, formatFCFA } from "@/lib/format";
import { Empty, FormRow, Section, SelectInput, SubmitButton, useEmployeeMutation } from "./common";
import type { FicheContext } from "./fiche-context";
import { tr, useI18n } from "@/lib/i18n";

type Parsed = z.output<typeof compensationSchema>;

/** Variation en % entre deux montants successifs (arrondie à 0,1 point). */
const variationPercent = (previous: number, current: number) =>
  previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;

export function CompensationTab({ ctx }: { ctx: FicheContext }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<CompensationRecord | "new" | null>(null);
  const canCreate = ctx.can("compensation", "create") && !ctx.record.archived_at;
  const canEdit = ctx.can("compensation", "edit") && !ctx.record.archived_at;

  const { data: rows = [], isLoading } = useQuery({
    queryKey: [...employeeKey(ctx.id), "compensation"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("compensation")
        .select("*")
        .eq("employee_id", ctx.id)
        .is("archived_at", null)
        .order("effective_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: contracts = [] } = useQuery({
    queryKey: [...employeeKey(ctx.id), "contracts-options"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contracts")
        .select("id, type, start_date, end_date, terminated_on")
        .eq("employee_id", ctx.id)
        .is("archived_at", null)
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const contractLabel = (c: { type: string; start_date: string }) =>
    tr("cmp.since", {
      type: CONTRACT_LABELS[c.type as ContractType] ?? c.type,
      date: formatDate(c.start_date),
    });

  const form = useForm<CompensationForm, unknown, Parsed>({
    resolver: zodResolver(compensationSchema),
    defaultValues: {
      amount: "",
      effectiveDate: todayIso(),
      contractId: "",
      baseSalary: "",
      sursalaire: "",
      transportAllowance: "",
      otherBenefits: "",
      conventionCategory: "",
    },
  });
  const { register, control, handleSubmit, reset, formState } = form;
  const errors = formState.errors;

  const save = useEmployeeMutation(
    ctx.id,
    async (v: Parsed) => {
      const values = {
        net_monthly_salary_fcfa: Number(v.amount),
        effective_date: v.effectiveDate,
        contract_id: v.contractId ? v.contractId : null,
        base_salary_fcfa: v.baseSalary === "" ? null : Number(v.baseSalary),
        sursalaire_fcfa: v.sursalaire === "" ? null : Number(v.sursalaire),
        transport_allowance_fcfa: v.transportAllowance === "" ? null : Number(v.transportAllowance),
        other_benefits: v.otherBenefits === "" ? null : v.otherBenefits,
        convention_category: v.conventionCategory === "" ? null : v.conventionCategory,
      };
      const { error } =
        editing && editing !== "new"
          ? await supabase.from("compensation").update(values).eq("id", editing.id)
          : await supabase.from("compensation").insert({ ...values, employee_id: ctx.id });
      if (error) throw error;
    },
    {
      success: t("cmp.1"),
      errorMessages: { "23505": "Une rémunération existe déjà à cette date d'effet." },
      onDone: () => setEditing(null),
    },
  );

  const open = (target: CompensationRecord | "new") => {
    reset(
      target === "new"
        ? {
            amount: "",
            effectiveDate: todayIso(),
            contractId: contracts[0]?.id ?? "",
            baseSalary: "",
            sursalaire: "",
            transportAllowance: "",
            otherBenefits: "",
            conventionCategory: "",
          }
        : {
            amount: String(target.net_monthly_salary_fcfa),
            effectiveDate: target.effective_date,
            contractId: target.contract_id ?? "",
            baseSalary: target.base_salary_fcfa === null ? "" : String(target.base_salary_fcfa),
            sursalaire: target.sursalaire_fcfa === null ? "" : String(target.sursalaire_fcfa),
            transportAllowance:
              target.transport_allowance_fcfa === null
                ? ""
                : String(target.transport_allowance_fcfa),
            otherBenefits: target.other_benefits ?? "",
            conventionCategory: target.convention_category ?? "",
          },
    );
    setEditing(target);
  };

  return (
    <Section
      title={t("fiche.tab.compensation")}
      description={t("cmp.2")}
      actions={
        canCreate ? (
          <Button size="sm" onClick={() => open("new")}>
            <Plus /> {t("cmp.3")}
          </Button>
        ) : undefined
      }
    >
      {isLoading ? (
        <Empty>{t("shell.loading")}</Empty>
      ) : rows.length === 0 ? (
        <Empty>{t("cmp.4")}</Empty>
      ) : (
        <ul className="divide-y">
          {rows.map((c, i) => {
            const older = rows[i + 1];
            const delta = older
              ? variationPercent(
                  Number(older.net_monthly_salary_fcfa),
                  Number(c.net_monthly_salary_fcfa),
                )
              : null;
            return (
              <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <span>
                  <span className="font-display text-lg font-bold">
                    {formatFCFA(Number(c.net_monthly_salary_fcfa))}
                  </span>
                  {i === 0 && (
                    <span className="ml-2 rounded-sm bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground">
                      {t("cmp.5")}
                    </span>
                  )}
                  <span className="block text-sm text-muted-foreground">
                    Depuis le {formatDate(c.effective_date)}
                    {c.contract_id &&
                      contracts.find((k) => k.id === c.contract_id) &&
                      ` · ${contractLabel(contracts.find((k) => k.id === c.contract_id)!)}`}
                    {c.base_salary_fcfa !== null &&
                      ` · base ${formatFCFA(Number(c.base_salary_fcfa))}`}
                    {delta !== null &&
                      ` · ${delta > 0 ? "+" : ""}${String(delta).replace(".", ",")} %`}
                  </span>
                </span>
                {canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => open(c)}>
                    <Pencil /> {t("cmp.6")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? t("cmp.new") : t("cmp.correct")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
            <FormRow
              label={t("cmp.7")}
              htmlFor="amount"
              error={errors.amount?.message}
              hint={t("cmp.8")}
            >
              <Input
                id="amount"
                inputMode="numeric"
                className="font-mono"
                aria-invalid={!!errors.amount}
                placeholder={t("cmp.9")}
                {...register("amount")}
              />
            </FormRow>
            <p className="text-sm font-medium">Composantes du contrat de travail (facultatif)</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <FormRow
                label="Salaire de base"
                htmlFor="baseSalary"
                error={errors.baseSalary?.message}
              >
                <Input
                  id="baseSalary"
                  inputMode="numeric"
                  className="font-mono"
                  {...register("baseSalary")}
                />
              </FormRow>
              <FormRow label="Sursalaire" htmlFor="sursalaire" error={errors.sursalaire?.message}>
                <Input
                  id="sursalaire"
                  inputMode="numeric"
                  className="font-mono"
                  {...register("sursalaire")}
                />
              </FormRow>
              <FormRow
                label="Indemnité de transport"
                htmlFor="transportAllowance"
                error={errors.transportAllowance?.message}
              >
                <Input
                  id="transportAllowance"
                  inputMode="numeric"
                  className="font-mono"
                  {...register("transportAllowance")}
                />
              </FormRow>
            </div>
            <FormRow
              label="Catégorie conventionnelle"
              htmlFor="conventionCategory"
              error={errors.conventionCategory?.message}
              hint="Ex. 7ème. Le salaire brut du contrat = base + sursalaire."
            >
              <Input
                id="conventionCategory"
                placeholder="7ème"
                {...register("conventionCategory")}
              />
            </FormRow>
            <FormRow
              label="Autres avantages"
              htmlFor="otherBenefits"
              error={errors.otherBenefits?.message}
            >
              <Input id="otherBenefits" {...register("otherBenefits")} />
            </FormRow>
            <FormRow
              label={t("cmp.10")}
              htmlFor="effectiveDate"
              error={errors.effectiveDate?.message}
            >
              <Input
                id="effectiveDate"
                type="date"
                aria-invalid={!!errors.effectiveDate}
                {...register("effectiveDate")}
              />
            </FormRow>
            <FormRow label={t("cmp.11")} error={errors.contractId?.message} hint={t("cmp.12")}>
              <Controller
                control={control}
                name="contractId"
                render={({ field }) => (
                  <SelectInput
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    emptyLabel={t("cmp.13")}
                    options={contracts.map((c) => ({ value: c.id, label: contractLabel(c) }))}
                  />
                )}
              />
            </FormRow>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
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
