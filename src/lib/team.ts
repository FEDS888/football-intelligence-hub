import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

/**
 * Whether the signed-in user is on the FEDS team (table team_members). Row level security only lets a user see
 * their own row, so this reveals nothing about other members. Used to show the private Studio page.
 */
export function useIsTeamMember() {
  const { user, loading } = useAuth();
  const q = useQuery({
    queryKey: ["team-member", user?.id ?? null],
    enabled: !!user,
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("team_members").select("user_id").maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  return { isMember: !!user && q.data === true, loading: loading || (!!user && q.isLoading) };
}
