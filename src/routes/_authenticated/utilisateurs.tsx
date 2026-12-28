import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { KeyRound, Loader2, Mail, Pencil, ShieldOff, UserPlus } from "lucide-react";

import { PageHeader, RequirePermission } from "@/components/app-shell";
import { FormRow } from "@/components/employees/common";
import { ExportButtons } from "@/components/export-buttons";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { accessErrorMessage } from "@/lib/access-requests";
import { adminUsersQuery, diffAssignments, userIsActive, type AdminUser } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import type { ExportTable } from "@/lib/table-export";
import { usePermission } from "@/lib/permissions";
import { dbErrorMessage, orgUnitsQuery, sitesQuery } from "@/lib/referentials";
import { ROLE_LABELS, ROLE_OPTIONS, useCurrentUser, type AppRole } from "@/lib/roles";
import {
  inviteEmployees,
  inviteUser,
  resetUserMfa,
  sendPasswordReset,
  setUserActive,
} from "@/lib/users.functions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/utilisateurs")({
  head: () => ({
    meta: [
      { title: "Utilisateurs — Fabri RH" },
      { name: "description", content: "Comptes, rôles, périmètres et accès des utilisateurs." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequirePermission resource="users" action="view">
      <UsersContent />
    </RequirePermission>
  ),
});

function UsersContent() {
  const { t } = useI18n();
  const canCreate = usePermission("users", "create");
  const { data: users, isLoading, error } = useQuery(adminUsersQuery);
  const { data: sites = [] } = useQuery(sitesQuery);
  const { data: units = [] } = useQuery(orgUnitsQuery);
  const [creating, setCreating] = useState(false);
  const [invitingEmployees, setInvitingEmployees] = useState(false);

  // Liste exportable : nom, e-mail, rôles et périmètres actifs, état du compte.
  const exportTable: ExportTable | null = users
    ? {
        name: "utilisateurs",
        headers: [
          t("usr.colName"),
          t("usr.colEmail"),
          t("usr.colRoles"),
          t("usr.colScope"),
          t("usr.colAccount"),
          t("usr.colCreated"),
        ],
        rows: users.map((u) => [
          u.fullName || null,
          u.email,
          u.roles
            .filter((r) => r.archived_at === null)
            .map((r) => ROLE_LABELS[r.role])
            .join(", ") || null,
          u.scopes
            .filter((s) => s.archived_at === null)
            .map(
              (s) =>
                (s.site_id && sites.find((x) => x.id === s.site_id)?.name) ||
                (s.org_unit_id && units.find((x) => x.id === s.org_unit_id)?.name) ||
                "",
            )
            .filter(Boolean)
            .join(", ") || null,
          userIsActive(u) ? t("usr.active") : t("usr.disabled"),
          formatDate(u.createdAt),
        ]),
      }
    : null;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow={t("nav.group.admin")}
        title={t("nav.users")}
        description={t("usr.1")}
        actions={
          <div className="flex flex-wrap gap-2">
            <ExportButtons table={exportTable} />
            {canCreate && (
              <>
                <Button variant="outline" onClick={() => setInvitingEmployees(true)}>
                  <Mail /> {t("usr.2")}
                </Button>
                <Button onClick={() => setCreating(true)}>
                  <UserPlus /> {t("usr.3")}
                </Button>
              </>
            )}
          </div>
        }
      />
      {isLoading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> {t("shell.loading")}
        </p>
      )}
      {error && <p className="text-sm text-destructive">{t("usr.4")}</p>}
      {users && (
        <ul className="divide-y rounded-lg border bg-card">
          {users.map((u) => (
            <UserItem key={u.id} user={u} />
          ))}
        </ul>
      )}
      <UserDialog mode="create" open={creating} onClose={() => setCreating(false)} />
      <InviteEmployeesDialog open={invitingEmployees} onClose={() => setInvitingEmployees(false)} />
    </div>
  );
}

type Confirm = { kind: "toggle" | "mfa" | "password"; user: AdminUser } | null;

function UserItem({ user }: { user: AdminUser }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { data: me } = useCurrentUser();
  const canEdit = usePermission("users", "edit");
  const { data: sites = [] } = useQuery(sitesQuery);
  const { data: units = [] } = useQuery(orgUnitsQuery);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const toggle = useServerFn(setUserActive);
  const mfa = useServerFn(resetUserMfa);
  const reset = useServerFn(sendPasswordReset);
  const isMe = me?.id === user.id;
  const active = userIsActive(user);

  const run = useMutation({
    mutationFn: async (c: NonNullable<Confirm>) => {
      if (c.kind === "toggle")
        await toggle({ data: { userId: c.user.id, active: !userIsActive(c.user) } });
      else if (c.kind === "mfa") await mfa({ data: { userId: c.user.id } });
      else
        await reset({
          data: { userId: c.user.id, redirectTo: `${window.location.origin}/reset-password` },
        });
    },
    onSuccess: (_d, c) => {
      toast.success(
        c.kind === "toggle"
          ? t("usr.accessUpdated")
          : c.kind === "mfa"
            ? t("usr.mfaReset")
            : t("usr.resetSent"),
      );
      queryClient.invalidateQueries({ queryKey: adminUsersQuery.queryKey });
      setConfirm(null);
    },
    onError: (e: Error) => {
      toast.error(e.message || t("err.generic"));
      setConfirm(null);
    },
  });

  const activeRoles = user.roles.filter((r) => r.archived_at === null);
  const scopeNames = user.scopes
    .filter((s) => s.archived_at === null)
    .map((s) =>
      s.site_id
        ? (sites.find((x) => x.id === s.site_id)?.name ?? t("usr.site"))
        : (units.find((x) => x.id === s.org_unit_id)?.name ?? t("usr.unit")),
    );

  return (
    <li className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span className="truncate">{user.fullName || user.email}</span>
          {isMe && <Badge variant="secondary">{t("usr.5")}</Badge>}
          {!active && (
            <Badge variant="outline">
              {user.roles.length ? t("usr.disabled") : t("usr.noRole")}
            </Badge>
          )}
        </p>
        <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        <p className="mt-1 flex flex-wrap gap-1">
          {activeRoles.map((r) => (
            <Badge key={r.id} variant="secondary">
              {ROLE_LABELS[r.role]}
            </Badge>
          ))}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {scopeNames.length
            ? t("usr.scopeIs", { names: scopeNames.join(", ") })
            : "Aucun site ni unité attribué"}{" "}
          · Créé le {formatDate(user.createdAt)}
        </p>
      </div>
      {canEdit && (
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil /> {t("common.edit")}
          </Button>
          {!isMe && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirm({ kind: "password", user })}
              >
                <KeyRound /> {t("auth.password")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirm({ kind: "mfa", user })}>
                <ShieldOff /> {t("usr.6")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirm({ kind: "toggle", user })}
              >
                {active ? t("usr.deactivate") : t("usr.reactivate")}
              </Button>
            </>
          )}
        </div>
      )}
      <UserDialog mode="edit" user={user} open={editing} onClose={() => setEditing(false)} />
      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "toggle"
                ? active
                  ? t("usr.q.deactivate")
                  : t("usr.q.reactivate")
                : confirm?.kind === "mfa"
                  ? t("usr.q.mfa")
                  : t("usr.q.reset")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "toggle" && active
                ? t("usr.d.deactivate", { email: user.email })
                : confirm?.kind === "toggle"
                  ? t("usr.d.reactivate", { email: user.email })
                  : confirm?.kind === "mfa"
                    ? t("usr.d.mfa", { email: user.email })
                    : t("usr.d.reset", { email: user.email })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={run.isPending}
              onClick={() => confirm && run.mutate(confirm)}
            >
              {t("common.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function CheckList({
  legend,
  items,
  selected,
  onToggle,
  idPrefix,
}: {
  legend: string;
  items: { value: string; label: string }[];
  selected: Set<string>;
  onToggle: (value: string) => void;
  idPrefix: string;
}) {
  const { t } = useI18n();
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("usr.7")}</p>
      ) : (
        <div className="grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2">
          {items.map((i) => (
            <label
              key={i.value}
              htmlFor={`${idPrefix}-${i.value}`}
              className="flex items-center gap-2 text-sm"
            >
              <Checkbox
                id={`${idPrefix}-${i.value}`}
                checked={selected.has(i.value)}
                onCheckedChange={() => onToggle(i.value)}
              />
              {i.label}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

const flip = (set: Set<string>, v: string) => {
  const next = new Set(set);
  if (next.has(v)) next.delete(v);
  else next.add(v);
  return next;
};

function UserDialog({
  mode,
  user,
  open,
  onClose,
}: {
  mode: "create" | "edit";
  user?: AdminUser;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const invite = useServerFn(inviteUser);
  const { data: sites = [] } = useQuery(sitesQuery);
  const { data: units = [] } = useQuery(orgUnitsQuery);
  const initial = (u?: AdminUser) => ({
    roles: new Set(u?.roles.filter((r) => !r.archived_at).map((r) => r.role as string) ?? []),
    sites: new Set(
      u?.scopes.filter((s) => !s.archived_at && s.site_id).map((s) => s.site_id!) ?? [],
    ),
    units: new Set(
      u?.scopes.filter((s) => !s.archived_at && s.org_unit_id).map((s) => s.org_unit_id!) ?? [],
    ),
  });
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState(initial(user));
  const [errors, setErrors] = useState<{ name?: string; email?: string; roles?: string }>({});

  const close = () => {
    onClose();
    setErrors({});
    if (mode === "create") {
      setFullName("");
      setEmail("");
      setState(initial());
    } else setState(initial(user));
  };

  const save = useMutation({
    mutationFn: async () => {
      if (mode === "create") {
        await invite({
          data: {
            fullName,
            email,
            roles: [...state.roles].filter(
              (r): r is Exclude<AppRole, "admin_rh" | "employe"> =>
                r !== "admin_rh" && r !== "employe",
            ),
            siteIds: [...state.sites],
            unitIds: [...state.units],
            redirectTo: `${window.location.origin}/reset-password`,
          },
        });
        return;
      }
      if (!user) return;
      const roleDiff = diffAssignments(
        user.roles.map((r) => ({ id: r.id, key: r.role, archived_at: r.archived_at })),
        state.roles,
      );
      const scopeKey = (s: AdminUser["scopes"][number]) =>
        s.site_id ? `site:${s.site_id}` : `unit:${s.org_unit_id}`;
      const wantedScopes = new Set(
        [...state.sites].map((x) => `site:${x}`).concat([...state.units].map((x) => `unit:${x}`)),
      );
      const scopeDiff = diffAssignments(
        user.scopes.map((s) => ({ id: s.id, key: scopeKey(s), archived_at: s.archived_at })),
        wantedScopes,
      );
      const now = new Date().toISOString();
      const run = async (p: PromiseLike<{ error: unknown }>) => {
        const { error } = await p;
        if (error) throw error;
      };
      if (roleDiff.insert.length)
        await run(
          supabase
            .from("user_roles")
            .insert(roleDiff.insert.map((role) => ({ user_id: user.id, role: role as AppRole }))),
        );
      if (roleDiff.restore.length)
        await run(
          supabase.from("user_roles").update({ archived_at: null }).in("id", roleDiff.restore),
        );
      if (roleDiff.archive.length)
        await run(
          supabase.from("user_roles").update({ archived_at: now }).in("id", roleDiff.archive),
        );
      if (scopeDiff.insert.length)
        await run(
          supabase
            .from("user_scopes")
            .insert(
              scopeDiff.insert.map((k) =>
                k.startsWith("site:")
                  ? { user_id: user.id, site_id: k.slice(5) }
                  : { user_id: user.id, org_unit_id: k.slice(5) },
              ),
            ),
        );
      if (scopeDiff.restore.length)
        await run(
          supabase.from("user_scopes").update({ archived_at: null }).in("id", scopeDiff.restore),
        );
      if (scopeDiff.archive.length)
        await run(
          supabase.from("user_scopes").update({ archived_at: now }).in("id", scopeDiff.archive),
        );
    },
    onSuccess: () => {
      toast.success(mode === "create" ? t("usr.invitationSent") : t("usr.accessUpdated"));
      queryClient.invalidateQueries({ queryKey: adminUsersQuery.queryKey });
      queryClient.invalidateQueries({ queryKey: ["current-user"] });
      close();
    },
    onError: (e: Error) => {
      const m = (e as { message?: string }).message ?? "";
      toast.error(
        m.includes("dernier") || m.includes("propres rôles") || mode === "create"
          ? m || dbErrorMessage(e)
          : dbErrorMessage(e),
      );
    },
  });

  function submit() {
    const next: typeof errors = {};
    if (mode === "create") {
      if (fullName.trim().length < 2) next.name = t("usr.errName");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = t("usr.errEmail");
    }
    if (state.roles.size === 0) next.roles = t("usr.errRole");
    setErrors(next);
    if (Object.keys(next).length === 0) save.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? t("usr.3")
              : t("usr.editTitle", { name: user?.fullName || user?.email || "" })}
          </DialogTitle>
          <DialogDescription>
            {mode === "create" ? t("usr.descCreate") : t("usr.descEdit")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {mode === "create" && (
            <>
              <FormRow label={t("usr.8")} htmlFor="user-name" error={errors.name}>
                <Input
                  id="user-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t("usr.9")}
                />
              </FormRow>
              <FormRow label={t("auth.email")} htmlFor="user-email" error={errors.email}>
                <Input
                  id="user-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="prenom.nom@exemple.com"
                />
              </FormRow>
            </>
          )}
          <div>
            <CheckList
              legend={t("usr.legendRoles")}
              idPrefix="role"
              items={ROLE_OPTIONS.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
              selected={state.roles}
              onToggle={(v) => setState((s) => ({ ...s, roles: flip(s.roles, v) }))}
            />
            {errors.roles && (
              <p role="alert" className="mt-1 text-sm text-destructive">
                {errors.roles}
              </p>
            )}
          </div>
          <CheckList
            legend={t("usr.legendSites")}
            idPrefix="site"
            items={sites.filter((s) => !s.archived_at).map((s) => ({ value: s.id, label: s.name }))}
            selected={state.sites}
            onToggle={(v) => setState((s) => ({ ...s, sites: flip(s.sites, v) }))}
          />
          <p className="text-sm text-muted-foreground">{t("usr.unitHelp")}</p>
          <CheckList
            legend={t("usr.legendUnits")}
            idPrefix="unit"
            items={units
              .filter((u) => !u.archived_at)
              .sort((a, b) => a.name.localeCompare(b.name, "fr"))
              .map((u) => ({ value: u.id, label: u.name }))}
            selected={state.units}
            onToggle={(v) => setState((s) => ({ ...s, units: flip(s.units, v) }))}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />}
            {mode === "create" ? "Envoyer l'invitation" : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Invitation par lot : chaque employé en poste, avec une adresse e-mail, reçoit un accès « employé ». */
function InviteEmployeesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const invite = useServerFn(inviteEmployees);
  const redirectTo =
    typeof window === "undefined" ? "" : `${window.location.origin}/reset-password`;
  const preview = useQuery({
    queryKey: ["invite-employees-preview"],
    queryFn: () => invite({ data: { dryRun: true, redirectTo } }),
    enabled: open,
    staleTime: 0,
  });
  const send = useMutation({
    mutationFn: () => invite({ data: { dryRun: false, redirectTo } }),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: adminUsersQuery.queryKey });
      queryClient.invalidateQueries({ queryKey: ["employee-account"] });
      queryClient.invalidateQueries({ queryKey: ["invite-employees-preview"] });
      toast.success(t("usr.accessGiven", { n: r.invited + r.linked }), {
        description: r.stoppedEarly
          ? t("usr.rateLimit")
          : r.failed.length > 0
            ? t("usr.toCheck", { n: r.failed.length })
            : t("usr.emailsSoon"),
      });
    },
    onError: (e) => toast.error(accessErrorMessage(e)),
  });
  const p = preview.data;
  const r = send.data;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("usr.2")}</DialogTitle>
          <DialogDescription>{t("usr.10")}</DialogDescription>
        </DialogHeader>
        {preview.isLoading && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> {t("usr.11")}
          </p>
        )}
        {preview.error && !r && (
          <div className="space-y-2 text-sm text-destructive" role="alert">
            <p>
              {t("usr.12")} {accessErrorMessage(preview.error)}
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={preview.isFetching}
              onClick={() => void preview.refetch()}
            >
              {t("common.retry")}
            </Button>
          </div>
        )}
        {p && !r && !preview.isError && (
          <ul className="space-y-1 text-sm">
            <li>{t("usr.willInvite", { n: p.eligible })}</li>
            <li className="text-muted-foreground">
              {t("usr.alreadyLinked", { n: p.alreadyLinked })}
            </li>
            <li className="text-muted-foreground">{t("usr.noValidEmail", { n: p.noEmail })}</li>
          </ul>
        )}
        {r && (
          <div className="space-y-2 text-sm" role="status">
            <p>
              {t("usr.invitationsSent", { n: r.invited })}
              {r.linked > 0 && t("usr.linkedExisting", { n: r.linked })}.
            </p>
            {r.stoppedEarly && <p className="text-destructive">{t("usr.13")}</p>}
            {r.failed.length > 0 && (
              <ul className="list-disc pl-5 text-destructive">
                {r.failed.slice(0, 10).map((f) => (
                  <li key={f.name}>
                    {f.name} : {f.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {r ? t("common.close") : t("common.cancel")}
          </Button>
          {!r && (
            <Button
              disabled={
                !p || p.eligible === 0 || preview.isError || preview.isFetching || send.isPending
              }
              onClick={() => send.mutate()}
            >
              {send.isPending && <Loader2 className="animate-spin" />}{" "}
              {t("usr.send", { n: p?.eligible ?? 0 })}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
