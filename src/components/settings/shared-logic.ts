import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/lib/permissions";
import { assignmentRefsQuery, countUsage, dbErrorMessage, type Usage } from "@/lib/referentials";

export type RefTable =
  | "sites"
  | "org_units"
  | "job_titles"
  | "job_title_aliases"
  | "categories"
  | "exit_reasons"
  | "document_types";

/** Droits d'écriture tels que la base les applique : l'interface ne fait que les refléter. */
export function useRefRights() {
  const { can } = usePermissions();
  return {
    canCreate: can("referentials", "create"),
    canEdit: can("referentials", "edit"),
    canArchive: can("referentials", "archive"),
  };
}

/**
 * Mutations communes. Aucune suppression : une ligne se crée, se modifie ou s'archive.
 * Pas de `.select()` après écriture : certaines lignes (motifs confidentiels) ne sont pas
 * relisibles par tous les rôles, et la relecture ferait échouer l'écriture.
 */
export function useRefMutations(table: RefTable, label: string) {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["ref", table] });
    queryClient.invalidateQueries({ queryKey: ["ref-history"] });
  };
  const onError = (e: unknown) => toast.error(dbErrorMessage(e));

  const save = useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id?: string | undefined;
      values: Record<string, unknown>;
    }) => {
      const query = supabase.from(table);
      const { error } = id
        ? await query.update(values as never).eq("id", id)
        : await query.insert(values as never);
      if (error) throw error;
      return !!id;
    },
    onSuccess: (updated) => {
      toast.success(updated ? `${label} modifié.` : `${label} créé.`);
      refresh();
    },
    onError,
  });

  const setArchived = useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase
        .from(table)
        .update({ archived_at: archived ? new Date().toISOString() : null } as never)
        .eq("id", id);
      if (error) throw error;
      return archived;
    },
    onSuccess: (archived) => {
      toast.success(archived ? `${label} archivé.` : `${label} restauré.`);
      refresh();
    },
    onError,
  });

  return { save, setArchived };
}

/**
 * Nombre d'affectations par élément. Les affectations ne sont lisibles qu'avec la permission
 * « assignments:view » : sans elle, `get` renvoie `null` (usage inconnu), jamais 0.
 */
export function useUsage(field: "org_unit_id" | "job_title_id" | "category_id") {
  const { can, ready } = usePermissions();
  const allowed = ready && can("assignments", "view");
  const { data } = useQuery({ ...assignmentRefsQuery, enabled: allowed });
  const map = data ? countUsage(data, field, new Date().toISOString().slice(0, 10)) : null;
  return {
    verifiable: allowed,
    get: (id: string): Usage | null => {
      if (!allowed || !map) return null;
      return map.get(id) ?? { current: 0, total: 0 };
    },
  };
}
