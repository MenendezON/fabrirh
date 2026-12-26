import { DraftTools, RequestFiles } from "@/components/request-tools";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { Empty, Section } from "@/components/employees/common";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  DOCUMENT_KINDS,
  DOCUMENT_KIND_LABELS,
  DOCUMENT_STATUS_LABELS,
  documentErrorMessage,
  documentStatusVariant,
  documentRequestRow,
  documentRequestSchema,
  type DocumentKind,
} from "@/lib/document-requests";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const key = (employeeId: string) => ["document-requests", employeeId];

/** « Mes attestations » : l'employé demande une attestation de travail ou de congé à la RH. */
export function MyDocumentRequestsTab({ employeeId }: { employeeId: string }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<DocumentKind>("attestation_travail");
  const [leaveStart, setLeaveStart] = useState("");
  const [leaveEnd, setLeaveEnd] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const {
    data: requests,
    isLoading,
    isError,
  } = useQuery({
    queryKey: key(employeeId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from("document_requests")
        .select("id, kind, leave_start, leave_end, note, status, review_note, created_at")
        .eq("employee_id", employeeId)
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(30);
      if (err) throw err;
      return data;
    },
  });
  const pendingKinds = new Set(
    (requests ?? []).filter((r) => r.status === "pending").map((r) => r.kind),
  );

  const send = useMutation({
    mutationFn: async () => {
      const parsed = documentRequestSchema.safeParse({ kind, leaveStart, leaveEnd, note });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? t("dre.invalid"));
      const { error: err } = await supabase
        .from("document_requests")
        .insert(documentRequestRow(employeeId, parsed.data));
      if (err) throw err;
    },
    onSuccess: () => {
      toast.success(t("dre.sent"));
      setNote("");
      setLeaveStart("");
      setLeaveEnd("");
      setError(null);
      queryClient.invalidateQueries({ queryKey: key(employeeId) });
    },
    onError: (e) => setError(documentErrorMessage(e)),
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error: err } = await supabase.rpc("cancel_document_request", { _id: id });
      if (err) throw err;
    },
    onSuccess: () => {
      toast.success(t("dre.cancelledToast"));
      queryClient.invalidateQueries({ queryKey: key(employeeId) });
    },
    onError: (e) => toast.error(documentErrorMessage(e)),
  });

  const alreadyPending = pendingKinds.has(kind);

  return (
    <div className="space-y-6">
      <Section title={t("dre.formTitle")}>
        <form
          className="grid gap-4 sm:max-w-xl px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            send.mutate();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="doc-kind">{t("dre.document")}</Label>
            <Select name="kind" value={kind} onValueChange={(v) => setKind(v as DocumentKind)}>
              <SelectTrigger id="doc-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOCUMENT_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {DOCUMENT_KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {kind === "attestation_conge" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="doc-start">{t("dre.leaveFrom")}</Label>
                <Input
                  name="start"
                  id="doc-start"
                  type="date"
                  value={leaveStart}
                  onChange={(e) => setLeaveStart(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="doc-end">{t("dre.leaveTo")}</Label>
                <Input
                  name="end"
                  id="doc-end"
                  type="date"
                  value={leaveEnd}
                  min={leaveStart || undefined}
                  onChange={(e) => setLeaveEnd(e.target.value)}
                />
              </div>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="doc-note">{t("dre.details")}</Label>
            <Textarea
              name="note"
              id="doc-note"
              rows={3}
              maxLength={500}
              placeholder={t("dre.detailsPh")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {alreadyPending && (
            <p role="status" className="text-sm text-muted-foreground">
              {t("dre.alreadyPending")}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div>
            <DraftTools
              kind="document"
              restore={(d) => {
                setKind(
                  d["kind"] === "attestation_conge" ? "attestation_conge" : "attestation_travail",
                );
                setLeaveStart(d["start"] ?? "");
                setLeaveEnd(d["end"] ?? "");
                setNote(d["note"] ?? "");
              }}
            />
            <Button type="submit" disabled={send.isPending || alreadyPending}>
              {send.isPending ? <Loader2 className="animate-spin" /> : <Send />} {t("dre.submit")}
            </Button>
          </div>
        </form>
      </Section>

      <Section title={t("dre.listTitle")}>
        {isLoading ? (
          <Empty>{t("dre.loading")}</Empty>
        ) : isError ? (
          <p role="alert" className="px-5 py-4 text-sm text-destructive">
            {t("dre.loadError")}
          </p>
        ) : (requests ?? []).length === 0 ? (
          <Empty>{t("dre.empty")}</Empty>
        ) : (
          <ul className="divide-y">
            {(requests ?? []).map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-sm"
              >
                <RequestFiles kind="document" id={r.id} />
                <div className="min-w-0">
                  <p className="font-medium">{DOCUMENT_KIND_LABELS[r.kind] ?? r.kind}</p>
                  <p className="text-muted-foreground">
                    {t("dre.requestedOn", { date: formatDate(r.created_at) })}
                    {r.leave_start && t("dre.leaveFromDate", { date: formatDate(r.leave_start) })}
                    {r.leave_end && t("dre.leaveToDate", { date: formatDate(r.leave_end) })}
                  </p>
                  {r.review_note && (
                    <p className="mt-1">{t("dre.hrReply", { note: r.review_note })}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={documentStatusVariant(r.status)}>
                    {DOCUMENT_STATUS_LABELS[r.status] ?? r.status}
                  </Badge>
                  {r.status === "pending" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={cancel.isPending && cancel.variables === r.id}
                      onClick={() => setConfirmId(r.id)}
                    >
                      {t("dre.cancel")}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <AlertDialog open={confirmId !== null} onOpenChange={(o) => !o && setConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dre.cancelTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("dre.cancelDesc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("dre.keep")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmId) cancel.mutate(confirmId);
                setConfirmId(null);
              }}
            >
              {t("dre.cancelYes")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
