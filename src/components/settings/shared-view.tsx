import { useState, type ReactNode } from "react";
import { Archive, Loader2, Plus, RotateCcw } from "lucide-react";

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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { describeUsage, type Usage } from "@/lib/referentials";
import { useI18n } from "@/lib/i18n";

export function Panel({
  title,
  description,
  count,
  showArchived,
  onShowArchived,
  onAdd,
  addLabel = "Ajouter",
  children,
}: {
  title: string;
  description: string;
  count: number;
  showArchived: boolean;
  onShowArchived: (v: boolean) => void;
  onAdd?: (() => void) | undefined;
  addLabel?: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <section className="rounded-lg border bg-card">
      <header className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold">
            {title}{" "}
            <span className="ml-1 text-sm font-medium text-muted-foreground">({count})</span>
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="flex items-center gap-4">
          <Label className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
            <Switch checked={showArchived} onCheckedChange={onShowArchived} />
            {t("shr.1")}
          </Label>
          {onAdd && (
            <Button size="sm" onClick={onAdd}>
              <Plus /> {addLabel}
            </Button>
          )}
        </div>
      </header>
      {children}
    </section>
  );
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export function ArchivedBadge() {
  const { t } = useI18n();
  return (
    <Badge variant="outline" className="text-muted-foreground">
      {t("emp.statusArchived")}
    </Badge>
  );
}

/**
 * Archivage avec confirmation. L'élément n'est jamais supprimé : il garde son historique
 * et n'est simplement plus proposé pour de nouvelles saisies.
 */
export function ArchiveControl({
  archived,
  itemName,
  usage,
  blockedReason,
  pending,
  onChange,
}: {
  archived: boolean;
  itemName: string;
  usage?: Usage | null | undefined;
  blockedReason?: string | undefined;
  pending: boolean;
  onChange: (archived: boolean) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  if (archived) {
    return (
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => onChange(false)}>
        <RotateCcw /> {t("common.restore")}
      </Button>
    );
  }
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending || !!blockedReason}
        title={blockedReason}
        onClick={() => setOpen(true)}
      >
        <Archive /> {t("common.archive")}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archiver « {itemName} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              {usage !== undefined && `${describeUsage(usage)} `}L'élément ne sera plus proposé pour
              de nouvelles saisies, mais les dossiers déjà rattachés conservent leur historique.
              Vous pourrez le restaurer à tout moment.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onChange(true);
                setOpen(false);
              }}
            >
              {t("common.archive")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function FormDialog({
  open,
  onOpenChange,
  title,
  submitDisabled,
  pending,
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submitDisabled?: boolean | undefined;
  pending: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!submitDisabled && !pending) onSubmit();
          }}
        >
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={submitDisabled || pending}>
              {pending && <Loader2 className="animate-spin" />}
              Enregistrer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="flex justify-center px-5 py-10 text-muted-foreground">
      <Loader2 className="animate-spin" aria-label={t("shr.2")} />
    </div>
  );
}

export function RowShell({ muted, children }: { muted?: boolean; children: ReactNode }) {
  return (
    <li
      className={`flex items-center justify-between gap-3 px-5 py-3 ${muted ? "opacity-60" : ""}`}
    >
      {children}
    </li>
  );
}
