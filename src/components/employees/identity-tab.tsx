import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  employeeSchema,
  GENDER_LABELS,
  GENDERS,
  ID_DOCUMENT_LABELS,
  ID_DOCUMENT_TYPES,
  KINSHIP_OPTIONS,
  kinshipLabel,
  MARITAL_LABELS,
  MARITAL_STATUS,
  sensitiveSchema,
  toEmployeePayload,
  toSensitivePayload,
  type EmployeeForm,
  type SensitiveForm,
} from "@/lib/employee-schemas";
import {
  employeeKey,
  fullName,
  managerOptionsQuery,
  type EmployeeRecord,
  type SensitiveRecord,
} from "@/lib/employees";
import { countryName, countryOptions } from "@/lib/countries";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import {
  Empty,
  FormRow,
  InfoGrid,
  ReadOnlyNotice,
  Section,
  SelectInput,
  SubmitButton,
  useEmployeeMutation,
} from "./common";
import type { FicheContext } from "./fiche-context";

const isProvisional = (m: string) => /^PROV-\d+$/.test(m);

export function IdentityTab({
  ctx,
  includeSensitive = true,
}: {
  ctx: FicheContext;
  includeSensitive?: boolean;
}) {
  return (
    <div className="space-y-6">
      <CivilSection ctx={ctx} />
      {includeSensitive && ctx.can("sensitive_data", "view") && <SensitiveSection ctx={ctx} />}
    </div>
  );
}

const toForm = (r: EmployeeRecord): EmployeeForm => ({
  matricule: r.matricule,
  lastName: r.last_name,
  firstNames: r.first_names,
  gender: r.gender ?? "",
  birthDate: r.birth_date ?? "",
  birthPlace: r.birth_place ?? "",
  address: r.address ?? "",
  maritalStatus: r.marital_status ?? "",
  childrenCount: String(r.children_count),
  phone: r.phone ?? "",
  email: r.email ?? "",
  professionalEmail: r.professional_email ?? "",
  nationalityCode: r.nationality_code ?? "",
  managerId: r.manager_id ?? "",
});

function CivilSection({ ctx }: { ctx: FicheContext }) {
  const { t, lang } = useI18n();
  const [editing, setEditing] = useState(false);
  const canEdit = ctx.can("employees", "edit") && !ctx.record.archived_at;
  const { data: managers = [] } = useQuery(managerOptionsQuery);
  const manager = managers.find((m) => m.employee_id === ctx.record.manager_id);

  const form = useForm<EmployeeForm>({
    resolver: zodResolver(employeeSchema),
    defaultValues: toForm(ctx.record),
  });
  const { register, control, handleSubmit, reset, formState } = form;
  const errors = formState.errors;

  const save = useEmployeeMutation(
    ctx.id,
    async (values: EmployeeForm) => {
      const { matricule, ...rest } = toEmployeePayload(values);
      // Le matricule est permanent, sauf s'il est encore provisoire (PROV-…) : il peut alors être remplacé une fois.
      const payload =
        isProvisional(ctx.record.matricule) && matricule ? { ...rest, matricule } : rest;
      const { error } = await supabase.from("employees").update(payload).eq("id", ctx.id);
      if (error) throw error;
    },
    { success: t("idt.1"), onDone: () => setEditing(false) },
  );

  const startEdit = () => {
    reset(toForm(ctx.record));
    setEditing(true);
  };

  const r = ctx.record;
  return (
    <Section
      title={t("idt.2")}
      actions={
        canEdit && !editing ? (
          <Button variant="outline" size="sm" onClick={startEdit}>
            <Pencil /> {t("common.edit")}
          </Button>
        ) : undefined
      }
    >
      {!editing ? (
        <InfoGrid
          items={[
            {
              label: t("newEmployee.matricule"),
              value: <span className="font-mono">{r.matricule}</span>,
            },
            { label: t("common.name"), value: r.last_name },
            { label: t("idt.3"), value: r.first_names },
            {
              label: t("idt.4"),
              value: r.gender ? GENDER_LABELS[r.gender as keyof typeof GENDER_LABELS] : null,
            },
            {
              label: t("idt.5"),
              value: r.birth_date
                ? `${formatDate(r.birth_date)}${ctx.metrics?.age_years != null ? ` (${ctx.metrics.age_years} ans)` : ""}`
                : null,
            },
            { label: t("idt.6"), value: r.birth_place },
            {
              label: t("idt.7"),
              value: r.marital_status
                ? MARITAL_LABELS[r.marital_status as keyof typeof MARITAL_LABELS]
                : null,
            },
            { label: t("idt.8"), value: String(r.children_count) },
            { label: t("idt.9"), value: r.phone },
            { label: t("idt.10"), value: r.email },
            { label: t("idt.11"), value: r.professional_email },
            {
              label: t("newEmployee.nationality"),
              value: r.nationality_code ? countryName(r.nationality_code, lang) : null,
            },
            { label: t("idt.12"), value: r.address },
            {
              label: t("idt.13"),
              value: manager
                ? `${manager.first_names} ${manager.last_name} (${manager.matricule})`
                : r.manager_id
                  ? t("idt.manager_out")
                  : null,
            },
          ]}
        />
      ) : (
        <form
          onSubmit={handleSubmit((v) => save.mutate(v))}
          className="grid gap-4 px-5 py-5 sm:grid-cols-2"
          noValidate
        >
          {isProvisional(r.matricule) ? (
            <FormRow
              label={t("newEmployee.matricule")}
              htmlFor="matricule"
              error={errors.matricule?.message}
              hint={t("idt.14")}
            >
              <Input id="matricule" className="font-mono" {...register("matricule")} />
            </FormRow>
          ) : (
            <FormRow label={t("newEmployee.matricule")} hint={t("idt.15")}>
              <Input value={r.matricule} disabled className="font-mono" />
            </FormRow>
          )}
          <span className="hidden sm:block" />
          <FormRow label={t("common.name")} htmlFor="lastName" error={errors.lastName?.message}>
            <Input
              id="lastName"
              aria-invalid={!!errors.lastName}
              placeholder={t("idt.16")}
              {...register("lastName")}
            />
          </FormRow>
          <FormRow label={t("idt.3")} htmlFor="firstNames" error={errors.firstNames?.message}>
            <Input
              id="firstNames"
              aria-invalid={!!errors.firstNames}
              placeholder={t("idt.17")}
              {...register("firstNames")}
            />
          </FormRow>
          <FormRow label={t("idt.4")} error={errors.gender?.message}>
            <Controller
              control={control}
              name="gender"
              render={({ field }) => (
                <SelectInput
                  value={field.value}
                  onChange={field.onChange}
                  emptyLabel={t("idt.18")}
                  options={GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] }))}
                />
              )}
            />
          </FormRow>
          <FormRow label={t("idt.5")} htmlFor="birthDate" error={errors.birthDate?.message}>
            <Input
              id="birthDate"
              type="date"
              aria-invalid={!!errors.birthDate}
              {...register("birthDate")}
            />
          </FormRow>
          <FormRow label={t("idt.6")} htmlFor="birthPlace" error={errors.birthPlace?.message}>
            <Input id="birthPlace" placeholder={t("idt.19")} {...register("birthPlace")} />
          </FormRow>
          <FormRow label={t("idt.7")} error={errors.maritalStatus?.message}>
            <Controller
              control={control}
              name="maritalStatus"
              render={({ field }) => (
                <SelectInput
                  value={field.value}
                  onChange={field.onChange}
                  emptyLabel={t("idt.20")}
                  options={MARITAL_STATUS.map((s) => ({ value: s, label: MARITAL_LABELS[s] }))}
                />
              )}
            />
          </FormRow>
          <FormRow label={t("idt.8")} htmlFor="childrenCount" error={errors.childrenCount?.message}>
            <Input
              id="childrenCount"
              inputMode="numeric"
              aria-invalid={!!errors.childrenCount}
              placeholder="0"
              {...register("childrenCount")}
            />
          </FormRow>
          <FormRow label={t("idt.9")} htmlFor="phone" error={errors.phone?.message}>
            <Input
              id="phone"
              type="tel"
              placeholder="+221 77 123 45 67"
              aria-invalid={!!errors.phone}
              {...register("phone")}
            />
          </FormRow>
          <FormRow label={t("idt.10")} htmlFor="email" error={errors.email?.message}>
            <Input
              id="email"
              type="email"
              aria-invalid={!!errors.email}
              placeholder="prenom.nom@exemple.sn"
              {...register("email")}
            />
          </FormRow>
          <FormRow
            label={t("idt.11")}
            htmlFor="professionalEmail"
            error={errors.professionalEmail?.message}
            hint={t("idt.21")}
          >
            <Input
              id="professionalEmail"
              type="email"
              aria-invalid={!!errors.professionalEmail}
              placeholder="prenom.nom@fabrimetal.sn"
              {...register("professionalEmail")}
            />
          </FormRow>
          <FormRow label={t("newEmployee.nationality")} error={errors.nationalityCode?.message}>
            <Controller
              control={control}
              name="nationalityCode"
              render={({ field }) => (
                <SelectInput
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("newEmployee.chooseCountry")}
                  emptyLabel={t("idt.20")}
                  options={countryOptions(lang)}
                />
              )}
            />
          </FormRow>
          <div className="sm:col-span-2">
            <FormRow label={t("idt.12")} htmlFor="address" error={errors.address?.message}>
              <Input id="address" placeholder={t("idt.22")} {...register("address")} />
            </FormRow>
          </div>
          <div className="sm:col-span-2">
            <FormRow label={t("idt.13")} error={errors.managerId?.message} hint={t("idt.23")}>
              <Controller
                control={control}
                name="managerId"
                render={({ field }) => (
                  <SelectInput
                    value={field.value}
                    onChange={field.onChange}
                    emptyLabel={t("common.none")}
                    options={managers
                      .filter((m) => m.employee_id !== ctx.id)
                      .map((m) => ({
                        value: m.employee_id ?? "",
                        label: `${m.last_name} ${m.first_names} (${m.matricule})`,
                      }))}
                  />
                )}
              />
            </FormRow>
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              {t("common.cancel")}
            </Button>
            <SubmitButton pending={save.isPending} />
          </div>
        </form>
      )}
    </Section>
  );
}

const sensitiveToForm = (s: SensitiveRecord | null): SensitiveForm => ({
  idDocumentType: s?.id_document_type ?? "",
  idDocumentNumber: s?.id_document_number ?? "",
  emergencyName: s?.emergency_contact_name ?? "",
  emergencyRelation: s?.emergency_contact_relation ?? "",
  emergencyPhone: s?.emergency_contact_phone ?? "",
});

export function SensitiveSection({
  ctx,
  mode = "all",
}: {
  ctx: FicheContext;
  mode?: "all" | "contact" | "document";
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const canEdit = ctx.can("sensitive_data", "edit") && !ctx.record.archived_at;
  const { data, isLoading } = useQuery({
    queryKey: [...employeeKey(ctx.id), "sensitive"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_sensitive")
        .select("*")
        .eq("employee_id", ctx.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const form = useForm<SensitiveForm>({
    resolver: zodResolver(sensitiveSchema),
    defaultValues: sensitiveToForm(null),
  });
  const { register, control, handleSubmit, reset, formState } = form;
  const errors = formState.errors;

  const save = useEmployeeMutation(
    ctx.id,
    async (values: SensitiveForm) => {
      const all = toSensitivePayload(values);
      const payload =
        mode === "all"
          ? all
          : mode === "contact"
            ? {
                emergency_contact_name: all.emergency_contact_name,
                emergency_contact_relation: all.emergency_contact_relation,
                emergency_contact_phone: all.emergency_contact_phone,
              }
            : {
                id_document_type: all.id_document_type,
                id_document_number: all.id_document_number,
              };
      const { error } = data
        ? await supabase.from("employee_sensitive").update(payload).eq("id", data.id)
        : await supabase.from("employee_sensitive").insert({ ...payload, employee_id: ctx.id });
      if (error) throw error;
    },
    { success: t("idt.24"), onDone: () => setEditing(false) },
  );

  return (
    <Section
      title={t(
        mode === "all" ? "idt.25" : mode === "contact" ? "fiche.primary" : "fiche.identityDoc",
      )}
      description={t("idt.26")}
      actions={
        canEdit && !editing ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              reset(sensitiveToForm(data ?? null));
              setEditing(true);
            }}
          >
            <Pencil /> {t("common.edit")}
          </Button>
        ) : undefined
      }
    >
      {isLoading ? (
        <Empty>{t("shell.loading")}</Empty>
      ) : !editing ? (
        <InfoGrid
          items={[
            {
              label: t("idt.27"),
              value: data?.id_document_type
                ? ID_DOCUMENT_LABELS[data.id_document_type as keyof typeof ID_DOCUMENT_LABELS]
                : null,
            },
            {
              label: t("idt.28"),
              value: data?.id_document_number ? (
                <span className="font-mono">{data.id_document_number}</span>
              ) : null,
            },
            { label: t("idt.29"), value: data?.emergency_contact_name },
            {
              label: t("idt.30"),
              value: data?.emergency_contact_relation
                ? kinshipLabel(data.emergency_contact_relation)
                : null,
            },
            { label: t("idt.31"), value: data?.emergency_contact_phone },
          ].filter((_, i) => mode === "all" || (mode === "contact" ? i >= 2 : i < 2))}
        />
      ) : (
        <form
          onSubmit={handleSubmit((v) => save.mutate(v))}
          className="grid gap-4 px-5 py-5 sm:grid-cols-2"
          noValidate
        >
          {mode !== "contact" && (
            <>
              <FormRow label={t("idt.27")} error={errors.idDocumentType?.message}>
                <Controller
                  control={control}
                  name="idDocumentType"
                  render={({ field }) => (
                    <SelectInput
                      value={field.value}
                      onChange={field.onChange}
                      emptyLabel={t("idt.20")}
                      options={ID_DOCUMENT_TYPES.map((t) => ({
                        value: t,
                        label: ID_DOCUMENT_LABELS[t],
                      }))}
                    />
                  )}
                />
              </FormRow>
              <FormRow
                label={t("idt.28")}
                htmlFor="idDocumentNumber"
                error={errors.idDocumentNumber?.message}
              >
                <Input
                  id="idDocumentNumber"
                  className="font-mono"
                  autoComplete="off"
                  placeholder={t("idt.32")}
                  {...register("idDocumentNumber")}
                />
              </FormRow>
            </>
          )}
          {mode !== "document" && (
            <>
              <FormRow
                label={t("idt.29")}
                htmlFor="emergencyName"
                error={errors.emergencyName?.message}
                hint={t("idt.33")}
              >
                <Input
                  id="emergencyName"
                  placeholder={t("idt.34")}
                  {...register("emergencyName")}
                />
              </FormRow>
              <FormRow
                label={t("idt.30")}
                htmlFor="emergencyRelation"
                error={errors.emergencyRelation?.message}
              >
                <Controller
                  control={control}
                  name="emergencyRelation"
                  render={({ field }) => (
                    <SelectInput
                      value={field.value}
                      onChange={field.onChange}
                      placeholder={t("idt.35")}
                      emptyLabel={t("idt.18")}
                      invalid={!!errors.emergencyRelation}
                      options={[
                        ...KINSHIP_OPTIONS.map((k) => ({ value: k, label: kinshipLabel(k) })),
                        // Une ancienne saisie libre reste sélectionnable : on ne la perd pas à la modification.
                        ...(field.value &&
                        !(KINSHIP_OPTIONS as readonly string[]).includes(field.value)
                          ? [{ value: field.value, label: field.value }]
                          : []),
                      ]}
                    />
                  )}
                />
              </FormRow>
              <FormRow
                label={t("idt.31")}
                htmlFor="emergencyPhone"
                error={errors.emergencyPhone?.message}
                hint={t("idt.36")}
              >
                <Input
                  id="emergencyPhone"
                  type="tel"
                  placeholder="+221 77 123 45 67"
                  {...register("emergencyPhone")}
                />
              </FormRow>
            </>
          )}
          <div className="flex items-end justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              {t("common.cancel")}
            </Button>
            <SubmitButton pending={save.isPending} />
          </div>
        </form>
      )}
      {!canEdit && !editing && <ReadOnlyNotice>{t("idt.37")}</ReadOnlyNotice>}
    </Section>
  );
}
