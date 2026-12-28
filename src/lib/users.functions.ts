import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { preferredInviteEmail } from "@/lib/invite-email";

const ROLES = [
  "admin_it",
  "drh",
  "gestionnaire_rh",
  "paie",
  "manager",
  "superviseur",
  "direction",
  "auditeur",
] as const;

const uuid = z.string().uuid();

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  fullName: z.string().trim().min(2).max(120),
  roles: z.array(z.enum(ROLES)).min(1).max(ROLES.length),
  siteIds: z.array(uuid).max(50).default([]),
  unitIds: z.array(uuid).max(200).default([]),
  redirectTo: z.string().url(),
});

type Ctx = {
  supabase: {
    rpc: (
      fn: "has_permission",
      args: { _resource: string; _action: string },
    ) => PromiseLike<{
      data: boolean | null;
      error: unknown;
    }>;
  };
};

async function requirePermission(ctx: Ctx, action: "create" | "edit") {
  const { data, error } = await ctx.supabase.rpc("has_permission", {
    _resource: "users",
    _action: action,
  });
  if (error || data !== true)
    throw new Error("Accès refusé : droits insuffisants pour gérer les utilisateurs.");
}

/** Trace dans le journal d'audit une opération d'administration qui ne passe pas par une table surveillée. */
async function logAdminEvent(
  actorId: string,
  targetId: string,
  event:
    "mfa_reset" | "password_reset" | "account_disabled" | "account_enabled" | "employees_invited",
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("audit_log").insert({
    created_by: actorId,
    table_name: "auth_users",
    record_id: targetId,
    action: "UPDATE",
    changed_fields: [event],
    new_data: { event, user_id: targetId },
  });
}

/** Création d'un compte par invitation, avec ses rôles et ses périmètres. */
export const inviteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: z.input<typeof inviteSchema>) => inviteSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "create");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: invited, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(data.email, {
      data: { full_name: data.fullName },
      redirectTo: data.redirectTo,
    });
    if (error || !invited.user) {
      const msg = error?.message ?? "";
      if (/already been registered|already exists/i.test(msg)) {
        throw new Error("Un compte existe déjà pour cette adresse e-mail.");
      }
      if (/rate limit/i.test(msg)) {
        throw new Error("Trop d'e-mails envoyés récemment. Réessayez plus tard.");
      }
      throw new Error("L'invitation n'a pas pu être envoyée.");
    }

    // Rôles et périmètres avec les droits de l'administrateur connecté (RLS + journal d'audit).
    const { error: roleError } = await context.supabase
      .from("user_roles")
      .insert(data.roles.map((role) => ({ user_id: invited.user.id, role })));
    if (roleError) {
      throw new Error("Invitation envoyée, mais les rôles n'ont pas pu être attribués.");
    }
    const scopes = [
      ...data.siteIds.map((site_id) => ({ user_id: invited.user.id, site_id })),
      ...data.unitIds.map((org_unit_id) => ({ user_id: invited.user.id, org_unit_id })),
    ];
    if (scopes.length > 0) {
      const { error: scopeError } = await context.supabase.from("user_scopes").insert(scopes);
      if (scopeError) {
        throw new Error("Invitation envoyée, mais les périmètres n'ont pas pu être enregistrés.");
      }
    }
    return { userId: invited.user.id };
  });

const targetSchema = z.object({ userId: uuid });

/** Désactive ou réactive un compte : rôles archivés ou restaurés, et connexion bloquée côté authentification. */
export const setUserActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { userId: string; active: boolean }) =>
    targetSchema.extend({ active: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePermission(context, "edit");
    if (data.userId === context.userId)
      throw new Error("Vous ne pouvez pas désactiver votre propre compte.");

    // Les rôles d'abord : les garde-fous de la base (dernier administrateur) s'appliquent ici.
    const { error: roleError } = await context.supabase
      .from("user_roles")
      .update({ archived_at: data.active ? null : new Date().toISOString() })
      .eq("user_id", data.userId);
    if (roleError) {
      const m = (roleError as { message?: string }).message ?? "";
      throw new Error(m.includes("dernier") ? m : "Modification refusée.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.active ? "none" : "876000h",
    });
    if (error)
      throw new Error("Les rôles ont été mis à jour, mais pas le blocage de la connexion.");
    await logAdminEvent(
      context.userId,
      data.userId,
      data.active ? "account_enabled" : "account_disabled",
    );
    return { ok: true };
  });

/** Envoie à l'utilisateur un e-mail de réinitialisation du mot de passe. */
export const sendPasswordReset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { userId: string; redirectTo: string }) =>
    targetSchema.extend({ redirectTo: z.string().url() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requirePermission(context, "edit");
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("email")
      .eq("id", data.userId)
      .maybeSingle();
    if (!profile?.email) throw new Error("Utilisateur introuvable.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.resetPasswordForEmail(profile.email, {
      redirectTo: data.redirectTo,
    });
    if (error) {
      throw new Error(
        /rate limit/i.test(error.message)
          ? "Trop d'e-mails envoyés récemment. Réessayez plus tard."
          : "L'e-mail n'a pas pu être envoyé.",
      );
    }
    await logAdminEvent(context.userId, data.userId, "password_reset");
    return { ok: true };
  });

/** Supprime les facteurs TOTP de l'utilisateur : il devra en enregistrer un nouveau à sa prochaine connexion. */
export const resetUserMfa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { userId: string }) => targetSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "edit");
    if (data.userId === context.userId) {
      throw new Error("Vous ne pouvez pas réinitialiser votre propre double authentification.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: list, error } = await supabaseAdmin.auth.admin.mfa.listFactors({
      userId: data.userId,
    });
    if (error) throw new Error("Impossible de lire les facteurs de cet utilisateur.");
    for (const factor of list?.factors ?? []) {
      const { error: delError } = await supabaseAdmin.auth.admin.mfa.deleteFactor({
        id: factor.id,
        userId: data.userId,
      });
      if (delError) throw new Error("La réinitialisation a échoué.");
    }
    await logAdminEvent(context.userId, data.userId, "mfa_reset");
    return { removed: list?.factors?.length ?? 0 };
  });

const inviteEmployeesSchema = z.object({
  /** Vide = tous les employés en poste sans compte. */
  employeeIds: z.array(uuid).max(1000).optional(),
  /** Simulation : compte seulement, n'envoie aucun e-mail. */
  dryRun: z.boolean().default(false),
  redirectTo: z.string().url(),
});

export type InviteEmployeesResult = {
  dryRun: boolean;
  /** Fiches éligibles : en poste, sans compte, avec une adresse e-mail valide. */
  eligible: number;
  invited: number;
  /** Compte déjà existant à cette adresse, simplement relié à la fiche. */
  linked: number;
  noEmail: number;
  alreadyLinked: number;
  failed: { name: string; reason: string }[];
  /** Vrai si l'envoi s'est arrêté (limite d'e-mails) : relancer plus tard pour le reste. */
  stoppedEarly: boolean;
};

/** Liste des demandes visibles par l'utilisateur, enrichie côté serveur avec le strict nécessaire.
 * Ne donne pas au gestionnaire de comptes un droit de lecture sur les dossiers RH.
 */
export const listAccessRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context, "create");
    const { data: requests, error } = await context.supabase
      .from("access_requests")
      .select("id, employee_id, note, status, created_at")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Impossible de lire les demandes d'accès.");
    if (!requests?.length) return [];

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: employees, error: employeeError } = await supabaseAdmin
      .from("employees")
      .select("id, first_names, last_name, matricule, professional_email, email")
      .in("id", [...new Set(requests.map((r) => r.employee_id))])
      .is("archived_at", null);
    if (employeeError)
      throw new Error("Impossible de lire les coordonnées des employés concernés.");
    const byId = new Map((employees ?? []).map((e) => [e.id, e]));
    return requests.map(({ employee_id, ...request }) => {
      const e = byId.get(employee_id);
      return {
        ...request,
        employee: e
          ? {
              name: `${e.first_names} ${e.last_name}`.trim(),
              matricule: e.matricule,
              invitationEmail: request.status === "pending" ? preferredInviteEmail(e) : null,
            }
          : null,
      };
    });
  });

/** Pagination stable : la limite PostgREST d'une réponse n'est pas la limite du lot. */
async function invitePages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  errorMessage: string,
): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(errorMessage);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < pageSize) return rows;
  }
}

/**
 * Donne un accès à des employés : invitation par e-mail, puis lien compte ↔ fiche. Le rôle « employé »
 * est attribué par la base (déclencheur) dès que le lien existe. Réservé à qui peut créer des comptes.
 */
async function runInviteEmployees(
  data: z.output<typeof inviteEmployeesSchema>,
  context: Ctx & { userId: string },
): Promise<InviteEmployeesResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  let query = supabaseAdmin
    .from("v_employee_current")
    .select("employee_id, first_names, last_name, professional_email, email")
    .is("archived_at", null)
    .eq("is_active", true);
  if (data.employeeIds?.length) query = query.in("employee_id", data.employeeIds);
  query = query.order("employee_id");
  const employees = await invitePages(
    (from, to) => query.range(from, to),
    "Impossible de lire la liste des employés.",
  );
  const links = await invitePages(
    (from, to) =>
      supabaseAdmin
        .from("profiles")
        .select("employee_id")
        .not("employee_id", "is", null)
        .order("employee_id")
        .range(from, to),
    "Impossible de vérifier les comptes déjà associés aux employés.",
  );
  const linked = new Set(links.map((l) => l.employee_id));

  const result: InviteEmployeesResult = {
    dryRun: data.dryRun,
    eligible: 0,
    invited: 0,
    linked: 0,
    noEmail: 0,
    alreadyLinked: 0,
    failed: [],
    stoppedEarly: false,
  };
  const todo: { id: string; name: string; email: string }[] = [];
  for (const e of employees ?? []) {
    if (!e.employee_id) continue;
    if (linked.has(e.employee_id)) {
      result.alreadyLinked += 1;
      continue;
    }
    const email = preferredInviteEmail(e);
    if (!email) {
      result.noEmail += 1;
      continue;
    }
    todo.push({
      id: e.employee_id,
      name: `${e.first_names ?? ""} ${e.last_name ?? ""}`.trim(),
      email,
    });
  }
  result.eligible = todo.length;
  if (data.dryRun) return result;

  for (const t of todo) {
    const { data: invited, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      t.email,
      {
        data: { full_name: t.name },
        redirectTo: data.redirectTo,
      },
    );
    let userId = invited?.user?.id;
    let existingAccount = false;
    if (inviteError || !userId) {
      const msg = inviteError?.message ?? "";
      if (/rate limit/i.test(msg)) {
        result.stoppedEarly = true;
        break;
      }
      if (/already been registered|already exists/i.test(msg)) {
        const { data: existing, error: existingError } = await supabaseAdmin
          .from("profiles")
          .select("id, employee_id")
          .eq("email", t.email)
          .maybeSingle();
        if (!existingError && existing && !existing.employee_id) {
          userId = existing.id;
          existingAccount = true;
        } else {
          result.failed.push({ name: t.name, reason: "Un compte existe déjà pour cette adresse." });
          continue;
        }
      } else {
        result.failed.push({ name: t.name, reason: "Invitation impossible." });
        continue;
      }
    }
    // Le déclencheur de création de compte peut déjà avoir effectué le lien.
    // Ne jamais déplacer un compte rattaché à un autre employé.
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("employee_id")
      .eq("id", userId)
      .maybeSingle();
    let linkOk = !profileError && profile?.employee_id === t.id;
    if (!profileError && profile && profile.employee_id === null) {
      const { data: updated, error: linkError } = await supabaseAdmin
        .from("profiles")
        .update({ employee_id: t.id })
        .eq("id", userId)
        .is("employee_id", null)
        .select("id")
        .maybeSingle();
      linkOk = !linkError && !!updated;
    }
    if (!linkOk) {
      result.failed.push({
        name: t.name,
        reason: "Lien du compte à la fiche impossible ou déjà associé à un autre dossier.",
      });
      continue;
    }
    if (existingAccount) result.linked += 1;
    else result.invited += 1;
  }
  await logAdminEvent(context.userId, context.userId, "employees_invited");
  return result;
}

export const inviteEmployees = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: z.input<typeof inviteEmployeesSchema>) => inviteEmployeesSchema.parse(input))
  .handler(async ({ data, context }): Promise<InviteEmployeesResult> => {
    await requirePermission(context, "create");
    return runInviteEmployees(data, context);
  });

const reviewSchema = z.object({
  requestId: uuid,
  approve: z.boolean(),
  note: z.string().trim().max(500).optional(),
  redirectTo: z.string().url(),
});

/**
 * Traite une demande d'accès (admin IT) : acceptée = invitation envoyée à l'employé puis demande clôturée ;
 * refusée = demande clôturée avec une note.
 */
export const reviewAccessRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: z.input<typeof reviewSchema>) => reviewSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requirePermission(context, "create");
    if (data.approve) {
      const { data: req, error: requestError } = await context.supabase
        .from("access_requests")
        .select("employee_id, status")
        .eq("id", data.requestId)
        .is("archived_at", null)
        .maybeSingle();
      if (requestError) throw new Error("Impossible de lire la demande d’accès.");
      if (!req || req.status !== "pending") throw new Error("Demande introuvable ou déjà traitée.");
      const r = await runInviteEmployees(
        { employeeIds: [req.employee_id], dryRun: false, redirectTo: data.redirectTo },
        context,
      );
      if (r.invited + r.linked === 0) {
        throw new Error(
          r.noEmail > 0
            ? "Cette fiche n'a pas d'adresse e-mail valide : complétez-la, puis réessayez."
            : (r.failed[0]?.reason ??
                (r.alreadyLinked > 0 ? "Cet employé a déjà un compte." : "Aucun accès créé.")),
        );
      }
    }
    const { error } = await context.supabase.rpc("review_access_request", {
      _id: data.requestId,
      _approve: data.approve,
      ...(data.note !== undefined ? { _note: data.note } : {}),
    });
    if (error) throw new Error(error.message ?? "La demande n'a pas pu être traitée.");
    return { ok: true };
  });
