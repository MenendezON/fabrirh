import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentUser } from "@/lib/roles";

export function useDepartureAccess() {
  const { data: user } = useCurrentUser();
  const roles = useQuery({
    queryKey: ["departure-roles", user?.id],
    enabled: !!user,
    staleTime: 60000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_roles");
      if (error) throw error;
      return data;
    },
  });
  return {
    user,
    roles,
    allowed: roles.data?.some((x) => ["drh", "paie", "admin_it", "manager"].includes(x)),
  };
}
