import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { CHIPS, MAX_FREE_TRANSFERS, type Plan } from "@/lib/myteam";
import type { Json } from "@/integrations/supabase/types";

const id = z.number().int().positive();
const PlanSchema = z.object({
  gw: z.number().int().min(1).max(38),
  lineup: z.object({ xi: z.array(id).length(11), bench: z.array(id).length(4), captain: id, vice: id }),
  chip: z.enum(CHIPS as [string, ...string[]]).nullable(),
  freeTransfers: z.number().int().min(0).max(MAX_FREE_TRANSFERS),
});

export type SavedTeam = { fplTeamId: number; plan: Plan | null };

/** Saved FPL team ID and plan of the signed-in user. Signed-out visitors get nothing and `canSave: false`. */
export function useSavedTeam() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["my-fpl-team", user?.id ?? null] as const;

  const query = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async (): Promise<SavedTeam | null> => {
      const { data, error } = await supabase.from("my_fpl_team").select("fpl_team_id, plan").maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const plan = PlanSchema.safeParse(data.plan);
      return { fplTeamId: data.fpl_team_id, plan: plan.success ? (plan.data as Plan) : null };
    },
  });

  const save = useMutation({
    mutationFn: async (v: SavedTeam) => {
      if (!user) throw new Error("not signed in");
      const { error } = await supabase.from("my_fpl_team").upsert({
        user_id: user.id,
        fpl_team_id: v.fplTeamId,
        plan: (v.plan ?? null) as unknown as Json,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: (_d, v) => qc.setQueryData(key, v),
  });

  return {
    canSave: !!user,
    loading: !!user && query.isLoading,
    saved: query.data ?? null,
    save: save.mutateAsync,
    saving: save.isPending,
    saveFailed: save.isError,
  };
}
