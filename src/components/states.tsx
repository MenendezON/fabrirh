import { Link } from "@tanstack/react-router";
import { AlertTriangle, Inbox, Loader2, Lock, SearchX } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { userMessage } from "@/lib/log";

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div role="status" className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden /> {label ?? t("common.loading")}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  title,
}: {
  error?: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const { t } = useI18n();
  return (
    <div role="alert" className="rounded-lg border border-destructive/40 bg-card p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 text-destructive" aria-hidden />
        <div>
          <p className="font-medium">{title ?? t("state.loadError")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{userMessage(error)}</p>
          {onRetry && (
            <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
              {t("common.retry")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed bg-card p-10 text-center">
      <Inbox className="size-6 text-muted-foreground" aria-hidden />
      <p className="mt-3 font-medium">{title}</p>
      {hint && <p className="mt-1 max-w-md text-sm text-muted-foreground">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Squelette de liste : la page garde sa forme pendant l'attente, ce qui paraît plus court qu'un cercle. */
export function ListSkeleton({
  rows = 6,
  label: labelProp,
}: {
  rows?: number;
  label?: string;
}) {
  const { t } = useI18n();
  const label = labelProp ?? t("common.loading");
  return (
    <div role="status" aria-label={label} className="space-y-3 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Aucun résultat : on explique pourquoi et on propose quoi faire ensuite. */
export function NoResults({
  query,
  suggestions,
  onClear,
  clearLabel,
}: {
  query?: string;
  suggestions?: string[];
  onClear?: () => void;
  clearLabel?: string;
}) {
  const { t } = useI18n();
  const tips = suggestions ?? [t("state.sugg1"), t("state.sugg2"), t("state.sugg3")];
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
      <SearchX className="size-6 text-muted-foreground" aria-hidden />
      <p className="mt-3 font-medium">
        {query ? t("state.noResultsFor", { q: query }) : t("state.noResults")}
      </p>
      <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
        {tips.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      {onClear && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onClear}>
          {clearLabel ?? t("state.clearAll")}
        </Button>
      )}
    </div>
  );
}

/** Accès refusé : dit pourquoi, et propose un chemin de retour. */
export function PermissionDenied({
  title,
  reason,
  backTo = "/accueil",
  backLabel,
}: {
  title?: string;
  reason: string;
  backTo?: "/accueil" | "/employes";
  backLabel?: string;
}) {
  const { t } = useI18n();
  return (
    <div role="alert" className="mx-auto max-w-md rounded-lg border bg-card p-8 text-center">
      <Lock className="mx-auto size-6 text-muted-foreground" aria-hidden />
      <h1 className="mt-3 text-xl font-bold">{title ?? t("state.restricted")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{reason}</p>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("state.askAdmin")}
      </p>
      <Button asChild className="mt-5">
        <Link to={backTo}>{backLabel ?? t("state.backHome")}</Link>
      </Button>
    </div>
  );
}
