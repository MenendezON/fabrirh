import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Star, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { assignmentSchema, todayIso, type AssignmentForm } from "@/lib/employee-schemas";
import { employeeKey, managerOptionsQuery } from "@/lib/employees";
import { formatDate } from "@/lib/format";
import {
  buildOrgTree,
  categoriesQuery,
  flattenTree,
  jobTitlesQuery,
  orgUnitsQuery,
  sitesQuery,
  STATUS_LABELS,
  type EmployeeStatus,
} from "@/lib/referentials";
import {
  Empty,
  FormRow,
  InfoGrid,
  Section,
  SelectInput,
  SubmitButton,
  useEmployeeMutation,
} from "./common";
import type { FicheContext } from "./fiche-context";
import { useI18n } from "@/lib/i18n";

export function AssignmentTab({ ctx }: { ctx: FicheContext }) {
  return (
    <div className="space-y-6">
      <AssignmentsSection ctx={ctx} />
      <ManagerSection ctx={ctx} />
      <SitesSection ctx={ctx} />
    </div>
  );
}

function AssignmentsSection({ ctx }: { ctx: FicheContext }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const canView = ctx.can("assignments", "view");
  const canCreate = ctx.can("assignments", "create") && !ctx.record.archived_at;
  const { data: units = [] } = useQuery(orgUnitsQuery);
  const { data: titles = [] } = useQuery(jobTitlesQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: [...employeeKey(ctx.id), "assignments"],
    enabled: canView,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignments")
        .select("*")
        .eq("employee_id", ctx.id)
        .is("archived_at", null)
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const unitName = (id: string | null) => units.find((u) => u.id === id)?.name ?? "—";
  const titleName = (id: string | null) => titles.find((t) => t.id === id)?.name ?? "—";
  const categoryCode = (id: string | null) => categories.find((c) => c.id === id)?.code ?? "—";
  const cur = ctx.current;
  const previousStart = rows[0]?.start_date ?? null;

  return (
    <Section
      title={t("asg.1")}
      description={t("asg.2")}
      actions={
        canCreate ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus /> {t("asg.3")}
          </Button>
        ) : undefined
      }
    >
      <InfoGrid
        items={[
          { label: t("emp.job"), value: cur?.job_title_name },
          { label: t("emp.unit"), value: cur?.org_unit_name },
          { label: t("emp.category"), value: cur?.category_code },
          { label: t("emp.proStatus"), value: cur?.status ? STATUS_LABELS[cur.status] : null },
          {
            label: t("asg.4"),
            value: cur?.assignment_start ? formatDate(cur.assignment_start) : null,
          },
        ]}
      />
      {canView && (
        <div className="border-t">
          <h3 className="px-5 pt-4 text-sm font-bold">{t("fiche.tab.history")}</h3>
          {isLoading ? (
            <Empty>{t("shell.loading")}</Empty>
          ) : rows.length === 0 ? (
            <Empty>{t("asg.5")}</Empty>
          ) : (
            <div className="overflow-x-auto px-2 pb-3">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t("asg.6")}</th>
                    <th className="px-3 py-2 font-medium">{t("emp.job")}</th>
                    <th className="px-3 py-2 font-medium">{t("emp.unit")}</th>
                    <th className="px-3 py-2 font-medium">{t("asg.7")}</th>
                    <th className="px-3 py-2 font-medium">{t("common.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap px-3 py-2">
                        {formatDate(a.start_date)} →{" "}
                        {a.end_date ? formatDate(a.end_date) : "en cours"}
                      </td>
                      <td className="px-3 py-2">{titleName(a.job_title_id)}</td>
                      <td className="px-3 py-2">{unitName(a.org_unit_id)}</td>
                      <td className="px-3 py-2">{categoryCode(a.category_id)}</td>
                      <td className="px-3 py-2">{a.status ? STATUS_LABELS[a.status] : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <AssignmentDialog
        ctx={ctx}
        open={open}
        onOpenChange={setOpen}
        previousStart={previousStart}
      />
    </Section>
  );
}

function AssignmentDialog({
  ctx,
  open,
  onOpenChange,
  previousStart,
}: {
  ctx: FicheContext;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  previousStart: string | null;
}) {
  const { t } = useI18n();
  const { data: units = [] } = useQuery(orgUnitsQuery);
  const { data: titles = [] } = useQuery(jobTitlesQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);

  const form = useForm<AssignmentForm>({
    resolver: zodResolver(assignmentSchema(previousStart)),
    defaultValues: {
      orgUnitId: "",
      jobTitleId: "",
      categoryId: "",
      status: "",
      startDate: todayIso(),
    },
  });
  const { control, register, handleSubmit, reset, setValue, getValues, formState } = form;
  const errors = formState.errors;

  const save = useEmployeeMutation(
    ctx.id,
    async (v: AssignmentForm) => {
      const { error } = await supabase.from("assignments").insert({
        employee_id: ctx.id,
        org_unit_id: v.orgUnitId,
        job_title_id: v.jobTitleId,
        category_id: v.categoryId || null,
        status: (v.status || null) as EmployeeStatus | null,
        start_date: v.startDate,
      });
      if (error) throw error;
    },
    {
      success: t("asg.8"),
      onDone: () => {
        onOpenChange(false);
        reset();
      },
    },
  );

  const unitOptions = flattenTree(buildOrgTree(units, false)).map((u) => ({
    value: u.id,
    label: `${"— ".repeat(u.depth)}${u.name}`,
  }));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("asg.3")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
          <FormRow label={t("emp.unit")} error={errors.orgUnitId?.message}>
            <Controller
              control={control}
              name="orgUnitId"
              render={({ field }) => (
                <SelectInput
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("asg.9")}
                  options={unitOptions}
                  invalid={!!errors.orgUnitId}
                />
              )}
            />
          </FormRow>
          <FormRow label={t("emp.job")} error={errors.jobTitleId?.message}>
            <Controller
              control={control}
              name="jobTitleId"
              render={({ field }) => (
                <SelectInput
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("asg.10")}
                  options={titles
                    .filter((t) => !t.archived_at)
                    .map((t) => ({ value: t.id, label: t.name }))}
                  invalid={!!errors.jobTitleId}
                />
              )}
            />
          </FormRow>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormRow label={t("emp.category")} error={errors.categoryId?.message}>
              <Controller
                control={control}
                name="categoryId"
                render={({ field }) => (
                  <SelectInput
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v);
                      // Le statut proposé suit la catégorie, sans écraser un choix déjà fait.
                      const cat = categories.find((c) => c.id === v);
                      if (cat && getValues("status") === "") setValue("status", cat.default_status);
                    }}
                    placeholder={t("asg.11")}
                    emptyLabel={t("asg.12")}
                    options={categories
                      .filter((c) => !c.archived_at)
                      .map((c) => ({ value: c.id, label: c.code }))}
                  />
                )}
              />
            </FormRow>
            <FormRow label={t("emp.proStatus")} error={errors.status?.message}>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <SelectInput
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("asg.13")}
                    emptyLabel={t("idt.18")}
                    options={Object.entries(STATUS_LABELS).map(([value, label]) => ({
                      value,
                      label,
                    }))}
                  />
                )}
              />
            </FormRow>
          </div>
          <FormRow
            label={t("ctt.19")}
            htmlFor="assignment-start"
            error={errors.startDate?.message}
            hint={previousStart ? t("asg.after", { date: formatDate(previousStart) }) : undefined}
          >
            <Input
              id="assignment-start"
              type="date"
              aria-invalid={!!errors.startDate}
              {...register("startDate")}
            />
          </FormRow>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <SubmitButton pending={save.isPending} />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SitesSection({ ctx }: { ctx: FicheContext }) {
  const { t } = useI18n();
  const canEdit = ctx.can("employees", "edit") && !ctx.record.archived_at;
  const { data: sites = [] } = useQuery(sitesQuery);
  const [toAdd, setToAdd] = useState("");

  const { data: links = [], isLoading } = useQuery({
    queryKey: [...employeeKey(ctx.id), "sites"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_sites")
        .select("*")
        .eq("employee_id", ctx.id)
        .is("archived_at", null);
      if (error) throw error;
      return data;
    },
  });

  const add = useEmployeeMutation(
    ctx.id,
    async (siteId: string) => {
      const { error } = await supabase
        .from("employee_sites")
        .insert({ employee_id: ctx.id, site_id: siteId, is_primary: links.length === 0 });
      if (error) throw error;
    },
    {
      success: t("asg.14"),
      errorMessages: { "23505": "Ce site est déjà rattaché à l'employé." },
      onDone: () => setToAdd(""),
    },
  );

  const makePrimary = useEmployeeMutation(
    ctx.id,
    async (linkId: string) => {
      // Un seul site principal à la fois : on retire l'ancien avant de désigner le nouveau.
      const old = links.find((l) => l.is_primary);
      if (old) {
        const { error } = await supabase
          .from("employee_sites")
          .update({ is_primary: false })
          .eq("id", old.id);
        if (error) throw error;
      }
      const { error } = await supabase
        .from("employee_sites")
        .update({ is_primary: true })
        .eq("id", linkId);
      if (error) throw error;
    },
    { success: t("asg.15") },
  );

  const remove = useEmployeeMutation(
    ctx.id,
    async (linkId: string) => {
      const { error } = await supabase
        .from("employee_sites")
        .update({ archived_at: new Date().toISOString(), is_primary: false })
        .eq("id", linkId);
      if (error) throw error;
    },
    { success: t("asg.16") },
  );

  const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? "Site inconnu";
  const available = sites.filter((s) => !s.archived_at && !links.some((l) => l.site_id === s.id));

  return (
    <Section title={t("asg.17")} description={t("asg.18")}>
      {isLoading ? (
        <Empty>{t("shell.loading")}</Empty>
      ) : links.length === 0 ? (
        <Empty>{t("asg.19")}</Empty>
      ) : (
        <ul className="divide-y">
          {links.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="flex items-center gap-2 font-medium">
                {siteName(l.site_id)} {l.is_primary && <Badge>{t("asg.20")}</Badge>}
              </span>
              {canEdit && (
                <span className="flex items-center gap-1">
                  {!l.is_primary && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={makePrimary.isPending}
                      onClick={() => makePrimary.mutate(l.id)}
                    >
                      <Star /> {t("asg.21")}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={remove.isPending || (l.is_primary && links.length > 1)}
                    title={l.is_primary && links.length > 1 ? t("asg.makeMainFirst") : undefined}
                    onClick={() => remove.mutate(l.id)}
                  >
                    <X /> {t("asg.22")}
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && available.length > 0 && (
        <div className="flex items-end gap-2 border-t px-5 py-4">
          <div className="flex-1">
            <FormRow label={t("asg.23")}>
              <SelectInput
                value={toAdd}
                onChange={setToAdd}
                options={available.map((s) => ({ value: s.id, label: s.name }))}
              />
            </FormRow>
          </div>
          <Button disabled={!toAdd || add.isPending} onClick={() => add.mutate(toAdd)}>
            {t("common.add")}
          </Button>
        </div>
      )}
    </Section>
  );
}

function ManagerSection({ ctx }: { ctx: FicheContext }) {
  const { t } = useI18n();
  const cache = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [selected, select] = useState("");
  const canEdit = ctx.can("employees", "edit") && !ctx.record.archived_at;
  const { data: managers = [], isLoading, isError } = useQuery(managerOptionsQuery);
  const current = ctx.record.manager_id;
  const manager = managers.find((m) => m.employee_id === current);
  const label = manager
    ? `${manager.first_names} ${manager.last_name} (${manager.matricule})`
    : current
      ? t("idt.manager_out")
      : t("common.none");
  const save = useEmployeeMutation(
    ctx.id,
    async (id: string) => {
      const { error } = await supabase
        .from("employees")
        .update({ manager_id: id || null })
        .eq("id", ctx.id)
        .select("id")
        .single();
      if (error) throw error;
    },
    {
      success: t("idt.1"),
      onDone: () => {
        setEditing(false);
        cache.invalidateQueries({ queryKey: ["daily"] });
      },
    },
  );
  return (
    <Section
      title={t("idt.13")}
      actions={
        canEdit && !editing ? (
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading || isError}
            onClick={() => {
              select(current ?? "");
              setEditing(true);
            }}
          >
            <Pencil />
            {t("common.edit")}
          </Button>
        ) : undefined
      }
    >
      {editing && canEdit ? (
        <form
          className="space-y-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(selected);
          }}
        >
          <FormRow label={t("idt.13")} htmlFor="manager" hint={t("idt.23")}>
            <SelectInput
              id="manager"
              value={selected}
              onChange={select}
              emptyLabel={t("common.none")}
              placeholder={label}
              options={managers
                .filter((m) => m.employee_id && m.employee_id !== ctx.id)
                .map((m) => ({
                  value: m.employee_id!,
                  label: `${m.last_name} ${m.first_names} (${m.matricule})`,
                }))}
            />
          </FormRow>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              {t("common.cancel")}
            </Button>
            <SubmitButton pending={save.isPending} disabled={selected === (current ?? "")} />
          </div>
        </form>
      ) : (
        <p className="p-5">{isLoading ? t("shell.loading") : label}</p>
      )}
    </Section>
  );
}
