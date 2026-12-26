import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { employeeKey } from "@/lib/employees";
import { dbErrorMessage } from "@/lib/referentials";

/**
 * Mutation liée à un dossier : rafraîchit la fiche et la liste, affiche un message de succès
 * ou l'erreur de la base en français. `errorMessages` permet de préciser un code d'erreur connu.
 */
export function useEmployeeMutation<TVars>(
  employeeId: string,
  fn: (vars: TVars) => Promise<void>,
  options: {
    success: string;
    /** Suite logique, affichée sous la confirmation. */
    next?: string;
    errorMessages?: Record<string, string>;
    onDone?: () => void;
  },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(options.success, options.next ? { description: options.next } : undefined);
      queryClient.invalidateQueries({ queryKey: employeeKey(employeeId) });
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      queryClient.invalidateQueries({ queryKey: ["hcm"] });
      options.onDone?.();
    },
    onError: (e) => {
      const code = (e as { code?: string } | null)?.code;
      toast.error((code && options.errorMessages?.[code]) || dbErrorMessage(e));
    },
  });
}
