-- 17-invitations-acces.sql — lecture de la vue pour les invitations côté serveur.
-- Ne modifie ni la matrice de permissions RH, ni les politiques RLS.
BEGIN;
GRANT SELECT ON public.v_employee_current TO service_role;
COMMIT;
