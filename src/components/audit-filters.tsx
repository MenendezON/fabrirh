import { FormRow, SelectInput } from "@/components/employees/common";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";

export type PeriodFilters = {
  user?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
};

export function UserFilter({
  value,
  users,
  onChange,
}: {
  value: string;
  users: { id: string; name: string }[];
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  return (
    <FormRow label={t("lbl.27")}>
      <SelectInput
        value={value}
        onChange={onChange}
        emptyLabel={t("aud.1")}
        options={users.map((u) => ({ value: u.id, label: u.name }))}
      />
    </FormRow>
  );
}

export function PeriodFilter({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (patch: { from?: string; to?: string }) => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <FormRow label={t("aud.2")} htmlFor="audit-from">
        <Input
          id="audit-from"
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => onChange({ from: e.target.value })}
        />
      </FormRow>
      <FormRow label={t("aud.3")} htmlFor="audit-to">
        <Input
          id="audit-to"
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => onChange({ to: e.target.value })}
        />
      </FormRow>
    </>
  );
}

export function Pager({
  page,
  hasNext,
  onPage,
}: {
  page: number;
  hasNext: boolean;
  onPage: (p: number) => void;
}) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t("emp.pagination")}
      className="mt-4 flex items-center justify-between text-sm"
    >
      <button
        type="button"
        className="rounded-md border px-3 py-1.5 enabled:hover:bg-muted disabled:opacity-50"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        {t("common.previous")}
      </button>
      <span className="text-muted-foreground">Page {page}</span>
      <button
        type="button"
        className="rounded-md border px-3 py-1.5 enabled:hover:bg-muted disabled:opacity-50"
        disabled={!hasNext}
        onClick={() => onPage(page + 1)}
      >
        {t("common.next")}
      </button>
    </nav>
  );
}
