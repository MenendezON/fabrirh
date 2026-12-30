import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  describeNotification,
  requestId,
  markNotificationsRead,
  notificationsQuery,
  unreadCount,
} from "@/lib/contracts";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export function NotificationBell({ inverted = false }: { inverted?: boolean }) {
  const { t, tn } = useI18n();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: rows = [], isError } = useQuery(notificationsQuery);
  const unread = unreadCount(rows);

  const markRead = useMutation({
    mutationFn: markNotificationsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationsQuery.queryKey }),
  });
  const unreadIds = rows.filter((n) => n.read_at === null).map((n) => n.id);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unread > 0 ? tn("nbl.unread", unread) : t("nbl.1")}
          className={`relative rounded-md p-2 ${inverted ? "hover:bg-sidebar-accent" : "hover:bg-muted"}`}
        >
          <Bell className="size-5" />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">{t("nbl.1")}</p>
          <Button
            variant="ghost"
            size="sm"
            disabled={unread === 0 || markRead.isPending}
            onClick={() => markRead.mutate(unreadIds)}
          >
            {t("nbl.2")}
          </Button>
        </div>
        {isError ? (
          <p className="px-4 py-6 text-sm text-destructive">{t("nbl.3")}</p>
        ) : rows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{t("nbl.4")}</p>
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {rows.map((n) => {
              const { title, detail } = describeNotification(n);
              const id = requestId(n.payload["request_id"]);
              const target =
                id && n.kind === "hr_request" && n.payload["overtime"] === true
                  ? "hs-" + id
                  : id && n.kind === "daily_request"
                    ? "daily-" + id
                    : n.kind === "hr_request"
                      ? id
                      : null;
              const isUnread = n.read_at === null;
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    disabled={!isUnread && !target}
                    onClick={() => {
                      if (isUnread) markRead.mutate([n.id]);
                      if (target) {
                        setOpen(false);
                        void navigate({ to: "/demandes", hash: target });
                      }
                    }}
                    className="block w-full px-4 py-3 text-left text-sm enabled:hover:bg-muted"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {isUnread && (
                        <span className="size-2 shrink-0 bg-primary" aria-label={t("nbl.5")} />
                      )}
                      {title}
                    </span>
                    {detail && <span className="mt-0.5 block text-muted-foreground">{detail}</span>}
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {formatDate(n.created_at)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
