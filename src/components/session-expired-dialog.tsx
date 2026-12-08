import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { notifySessionExpired, onSessionExpired } from "@/lib/session-expiry";
import { useI18n } from "@/lib/i18n";

/**
 * Session expirée : on le dit, on rassure (les saisies en cours sont gardées dans l'onglet)
 * et on ramène à la connexion puis à la page d'origine.
 */
export function SessionExpiredDialog() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  useEffect(() => onSessionExpired(() => setOpen(true)), []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setTimeout(notifySessionExpired, 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const back = async () => {
    const redirect = location.href;
    queryClient.clear();
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // la session est déjà invalide
    }
    setOpen(false);
    navigate({ to: "/auth", search: { redirect }, replace: true });
  };

  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("sed.1")}</AlertDialogTitle>
          <AlertDialogDescription>{t("sed.2")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => void back()}>{t("sed.3")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
