import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock, Pencil } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { usePermissions } from "@/lib/permissions";
import { exitReasonsQuery, normalize, type ExitReason } from "@/lib/referentials";
import {
  ArchiveControl,
  ArchivedBadge,
  EmptyRow,
  Field,
  FormDialog,
  Loading,
  Panel,
  RowShell,
  useRefMutations,
  useRefRights,
} from "./shared";
import { useI18n } from "@/lib/i18n";

export function ExitReasonsPanel() {
  const { t } = useI18n();
  const { data, isLoading } = useQuery(exitReasonsQuery);
  const rights = useRefRights();
  const { can } = usePermissions();
  const { save, setArchived } = useRefMutations("exit_reasons", "Motif");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<ExitReason | "new" | null>(null);
  const [name, setName] = useState("");
  const [confidential, setConfidential] = useState(false);
  const [order, setOrder] = useState("0");

  const rows = (data ?? []).filter((r) => showArchived || !r.archived_at);
  const open = (t: ExitReason | "new") => {
    setName(t === "new" ? "" : t.name);
    setConfidential(t === "new" ? false : t.is_confidential);
    setOrder(t === "new" ? String(((data?.length ?? 0) + 1) * 10) : String(t.sort_order));
    setEditing(t);
  };
  const orderValue = Number(order);

  return (
    <Panel
      title={t("parametres.6")}
      description={t("exr.1")}
      count={rows.length}
      showArchived={showArchived}
      onShowArchived={setShowArchived}
      onAdd={rights.canCreate ? () => open("new") : undefined}
      addLabel="Nouveau motif"
    >
      {!can("sensitive_data", "view") && (
        <p className="border-b bg-muted px-5 py-2.5 text-xs text-muted-foreground">{t("exr.2")}</p>
      )}
      {isLoading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyRow>{t("exr.3")}</EmptyRow>
      ) : (
        <ul className="divide-y">
          {rows.map((r) => (
            <RowShell key={r.id} muted={!!r.archived_at}>
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {r.name}
                {r.is_confidential && (
                  <Badge variant="secondary" className="gap-1">
                    <Lock className="size-3" /> {t("ctt.27")}
                  </Badge>
                )}
                {r.archived_at && <ArchivedBadge />}
              </span>
              <span className="flex items-center gap-1">
                {rights.canEdit && !r.archived_at && (
                  <Button variant="ghost" size="sm" onClick={() => open(r)}>
                    <Pencil /> {t("common.edit")}
                  </Button>
                )}
                {rights.canArchive && (
                  <ArchiveControl
                    archived={!!r.archived_at}
                    itemName={r.name}
                    pending={setArchived.isPending}
                    onChange={(archived) => setArchived.mutate({ id: r.id, archived })}
                  />
                )}
              </span>
            </RowShell>
          ))}
        </ul>
      )}
      <FormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === "new" ? "Nouveau motif de sortie" : "Modifier le motif"}
        submitDisabled={!normalize(name) || !Number.isInteger(orderValue)}
        pending={save.isPending}
        onSubmit={() =>
          save.mutate(
            {
              id: editing && editing !== "new" ? editing.id : undefined,
              values: {
                name: normalize(name),
                is_confidential: confidential,
                sort_order: orderValue,
              },
            },
            { onSuccess: () => setEditing(null) },
          )
        }
      >
        <Field label={t("dty.4")}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("exr.4")}
            autoFocus
          />
        </Field>
        <Label className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5 font-normal">
          <span>
            {t("exr.5")}
            <span className="block text-xs text-muted-foreground">{t("exr.6")}</span>
          </span>
          <Switch checked={confidential} onCheckedChange={setConfidential} />
        </Label>
        <Field label={t("orgt.8")}>
          <Input
            type="number"
            inputMode="numeric"
            placeholder={t("orgt.9")}
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          />
        </Field>
      </FormDialog>
    </Panel>
  );
}
