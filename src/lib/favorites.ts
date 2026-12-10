import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

// Favorite teams of the signed-in user, keyed by the club `code`. Anonymous visitors get an empty set
// and `canFavorite: false`; the database enforces the same rule with row level security.
export function useFavoriteTeams() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["favorites", user?.id ?? null] as const;

  const query = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async (): Promise<number[]> => {
      const { data, error } = await supabase.from("favorite_teams").select("team_code");
      if (error) throw error;
      return (data ?? []).map((r) => r.team_code);
    },
  });

  const toggle = useMutation({
    mutationFn: async ({ code, on }: { code: number; on: boolean }) => {
      if (!user) throw new Error("not signed in");
      const res = on
        ? await supabase.from("favorite_teams").insert({ user_id: user.id, team_code: code })
        : await supabase.from("favorite_teams").delete().eq("team_code", code).eq("user_id", user.id);
      if (res.error) throw res.error;
    },
    onMutate: async ({ code, on }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<number[]>(key) ?? [];
      qc.setQueryData<number[]>(key, on ? [...new Set([...prev, code])] : prev.filter((c) => c !== code));
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx) qc.setQueryData(key, ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const codes = query.data ?? [];
  const isFavorite = useCallback((code: number) => codes.includes(code), [codes]);
  return { canFavorite: !!user, isFavorite, toggle: toggle.mutate, failed: toggle.isError };
}
