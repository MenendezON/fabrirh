import { clearDraft, useFormDraft } from "@/lib/drafts";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  employeeSchema,
  GENDER_LABELS,
  GENDERS,
  MARITAL_LABELS,
  MARITAL_STATUS,
  toEmployeePayload,
  type EmployeeForm,
} from "@/lib/employee-schemas";
import { countryOptions, DEFAULT_COUNTRY } from "@/lib/countries";
import { managerOptionsQuery } from "@/lib/employees";
import { dbErrorMessage, sitesQuery } from "@/lib/referentials";
import { useI18n } from "@/lib/i18n";
import { FormRow, SelectInput, SubmitButton } from "./common";

const DRAFT_KEY = "new-employee";

const EMPTY: EmployeeForm = {
  matricule: "",
  lastName: "",
  firstNames: "",
  gender: "M",
  birthDate: "",
  birthPlace: "",
  address: "",
  maritalStatus: "",
  childrenCount: "0",
  phone: "",
  email: "",
  professionalEmail: "",
  nationalityCode: DEFAULT_COUNTRY,
  managerId: "",
};

export function NewEmployeeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: sites = [] } = useQuery(sitesQuery);
  const { data: managers = [] } = useQuery(managerOptionsQuery);

  const [siteId, setSiteId] = useState("");
  const form = useForm<EmployeeForm>({
    resolver: zodResolver(employeeSchema),
    defaultValues: EMPTY,
  });
  const { control, register, handleSubmit, reset, formState } = form;
  const errors = formState.errors;

  useFormDraft(form, DRAFT_KEY, open, () => toast.info(t("nwe.1")));

  const create = useMutation({
    mutationFn: async (v: EmployeeForm) => {
      // Le matricule est attribué automatiquement par la base (0001, 0002…) : on ne l'envoie pas.
      const { matricule: _auto, ...payload } = toEmployeePayload(v);
      const { data, error } = await supabase
        .from("employees")
        .insert(payload)
        .select("id")
        .single();
      if (error) throw error;
      let siteLinked = true;
      if (siteId) {
        const { error: siteError } = await supabase
          .from("employee_sites")
          .insert({ employee_id: data.id, site_id: siteId, is_primary: true });
        siteLinked = !siteError;
      }
      return { id: data.id, siteLinked };
    },
    onSuccess: ({ id, siteLinked }) => {
      toast.success(t("nwe.2"), {
        description: t("nwe.3"),
      });
      if (!siteLinked) toast.warning(t("nwe.4"));
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      onOpenChange(false);
      reset(EMPTY);
      clearDraft(DRAFT_KEY);
      setSiteId("");
      navigate({ to: "/employes/$employeeId", params: { employeeId: id } });
    },
    onError: (e) => toast.error(dbErrorMessage(e)),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          reset(EMPTY);
          clearDraft(DRAFT_KEY);
        }
        setSiteId("");
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("newEmployee.title")}</DialogTitle>
          <DialogDescription>{t("newEmployee.description")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={handleSubmit((v) => create.mutate(v))}
          className="grid gap-4 sm:grid-cols-2"
          noValidate
        >
          <FormRow
            label={t("newEmployee.matricule")}
            htmlFor="n-matricule"
            hint={t("newEmployee.matriculeHint")}
          >
            <Input
              id="n-matricule"
              className="font-mono"
              value={t("newEmployee.matriculeAuto")}
              readOnly
              disabled
              aria-readonly="true"
            />
          </FormRow>
          <FormRow label={t("lbl.35")}>
            <SelectInput
              value={siteId}
              onChange={setSiteId}
              emptyLabel={t("nwe.5")}
              options={sites
                .filter((s) => !s.archived_at)
                .map((s) => ({ value: s.id, label: s.name }))}
            />
          </FormRow>
          <FormRow label={t("common.name")} htmlFor="n-last" error={errors.lastName?.message}>
            <Input
              id="n-last"
              aria-invalid={!!errors.lastName}
              placeholder={t("idt.16")}
              {...register("lastName")}
            />
          </FormRow>
          <FormRow label={t("idt.3")} htmlFor="n-first" error={errors.firstNames?.message}>
            <Input
              id="n-first"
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
          <FormRow label={t("idt.5")} htmlFor="n-birth" error={errors.birthDate?.message}>
            <Input
              id="n-birth"
              type="date"
              aria-invalid={!!errors.birthDate}
              {...register("birthDate")}
            />
          </FormRow>
          <FormRow label={t("idt.6")} htmlFor="n-place" error={errors.birthPlace?.message}>
            <Input id="n-place" placeholder={t("idt.19")} {...register("birthPlace")} />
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
          <FormRow label={t("idt.8")} htmlFor="n-children" error={errors.childrenCount?.message}>
            <Input
              id="n-children"
              inputMode="numeric"
              aria-invalid={!!errors.childrenCount}
              placeholder="0"
              {...register("childrenCount")}
            />
          </FormRow>
          <FormRow label={t("idt.9")} htmlFor="n-phone" error={errors.phone?.message}>
            <Input
              id="n-phone"
              type="tel"
              placeholder="+221 77 123 45 67"
              aria-invalid={!!errors.phone}
              {...register("phone")}
            />
          </FormRow>
          <FormRow label={t("idt.10")} htmlFor="n-email" error={errors.email?.message}>
            <Input
              id="n-email"
              type="email"
              aria-invalid={!!errors.email}
              placeholder={t("nwe.6")}
              {...register("email")}
            />
          </FormRow>
          <FormRow
            label={t("idt.11")}
            htmlFor="n-proemail"
            error={errors.professionalEmail?.message}
            hint={t("idt.21")}
          >
            <Input
              id="n-proemail"
              type="email"
              aria-invalid={!!errors.professionalEmail}
              placeholder={t("nwe.7")}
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
            <FormRow label={t("idt.12")} htmlFor="n-address" error={errors.address?.message}>
              <Input id="n-address" placeholder={t("idt.22")} {...register("address")} />
            </FormRow>
          </div>
          <div className="sm:col-span-2">
            <FormRow label={t("idt.13")} error={errors.managerId?.message}>
              <Controller
                control={control}
                name="managerId"
                render={({ field }) => (
                  <SelectInput
                    value={field.value}
                    onChange={field.onChange}
                    emptyLabel={t("common.none")}
                    options={managers.map((m) => ({
                      value: m.employee_id ?? "",
                      label: `${m.last_name} ${m.first_names} (${m.matricule})`,
                    }))}
                  />
                )}
              />
            </FormRow>
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <SubmitButton pending={create.isPending}>{t("nwe.8")}</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
