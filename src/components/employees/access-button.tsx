import { useState } from "react";
import { DraftTools, RequestFiles } from "@/components/request-tools";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { accessErrorMessage } from "@/lib/access-requests";
import { usePermission } from "@/lib/permissions";
import { inviteEmployees } from "@/lib/users.functions";
import { useI18n } from "@/lib/i18n";

/**
 * Sur la fiche : indique si l'employé a un compte. Sans compte : l'admin IT le crée directement ;
 * la DRH / les gestionnaires RH envoient une demande à l'admin IT.
 */
export function AccessButton({ employeeId }: { employeeId: string }) {
  const { t, lang } = useI18n();
  const [note, setNote] = useState("");
  const canCreate = usePermission("users", "create");
  const canRequest = usePermission("employees", "edit");
  const queryClient = useQueryClient();
  const invite = useServerFn(inviteEmployees);
  const accountKey = ["employee-account", employeeId];
  const requestKey = ["employee-access-request", employeeId];

  const { data: hasAccount, error: accountError } = useQuery({
    queryKey: accountKey,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("employee_has_account", {
        _employee_id: employeeId,
      });
      if (error) throw error;
      return data === true;
    },
  });
  const { data: pending } = useQuery({
    queryKey: requestKey,
    enabled: hasAccount === false && (canRequest || canCreate),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("access_requests")
        .select("id")
        .eq("employee_id", employeeId)
        .eq("status", "pending")
        .is("archived_at", null)
        .maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    },
  });

  const give = useMutation({
    mutationFn: () =>
      invite({
        data: {
          employeeIds: [employeeId],
          dryRun: false,
          redirectTo: `${window.location.origin}/reset-password`,
        },
      }),
    onSuccess: (r) => {
      if (r.invited + r.linked > 0) {
        toast.success(t("acb.1"), {
          description: t("acb.2"),
        });
        queryClient.invalidateQueries({ queryKey: accountKey });
        queryClient.invalidateQueries({ queryKey: requestKey });
      } else if (r.noEmail > 0) {
        toast.error(t("acb.3"), {
          description: t("acb.4"),
        });
      } else {
        toast.error(r.failed[0]?.reason ?? t("acc.noneCreated"));
      }
    },
    onError: (e) => toast.error(accessErrorMessage(e)),
  });

  const ask = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("access_requests")
        .insert({ employee_id: employeeId, note: note.trim() || null });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("acb.5"));
      queryClient.invalidateQueries({ queryKey: requestKey });
    },
    onError: (e) => toast.error(accessErrorMessage(e)),
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("cancel_access_request", { _id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("acb.6"));
      queryClient.invalidateQueries({ queryKey: requestKey });
    },
    onError: (e) => toast.error(accessErrorMessage(e)),
  });

  if (accountError) return null; // fiche hors périmètre ou session incomplète : rien à proposer
  if (hasAccount === undefined) return null;
  if (hasAccount) return <Badge variant="secondary">{t("acb.7")}</Badge>;
  if (canCreate) {
    return (
      <Button variant="outline" size="sm" disabled={give.isPending} onClick={() => give.mutate()}>
        {give.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />} Donner l'accès
      </Button>
    );
  }
  if (!canRequest) return <Badge variant="outline">{t("acb.8")}</Badge>;
  if (pending) {
    return (
      <div className="flex items-center gap-2">
        <Badge variant="outline">{t("acb.9")}</Badge>
        <RequestFiles id={pending} kind="access" />
        <Button
          variant="ghost"
          size="sm"
          disabled={cancel.isPending}
          onClick={() => cancel.mutate(pending)}
        >
          {t("common.cancel")}
        </Button>
      </div>
    );
  }
  return (
    <details className="max-w-sm rounded-md border p-2 text-sm">
      <summary className="cursor-pointer">
        {lang === "fr" ? "Demander l’accès" : "Request access"}
      </summary>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask.mutate();
        }}
      >
        <textarea
          className="mt-2 w-full rounded border p-2"
          aria-label="Note"
          name="note"
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
        />
        <DraftTools kind={"access_" + employeeId} restore={(d) => setNote(d["note"] ?? "")} />
        <Button type="submit" disabled={ask.isPending}>
          {ask.isPending ? <Loader2 className="animate-spin" /> : <Send />}
          {lang === "fr" ? "Envoyer" : "Send"}
        </Button>
      </form>
    </details>
  );
}
