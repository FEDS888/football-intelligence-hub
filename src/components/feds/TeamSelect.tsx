import type { Team } from "@/lib/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { badgeUrl } from "@/lib/types";

export function TeamSelect({ teams, value, onChange, placeholder }: { teams: Team[]; value?: number | undefined; onChange: (id: number) => void; placeholder: string }) {
  return (
    <Select {...(value ? { value: String(value) } : {})} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="w-64"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {teams.map((t) => (
          <SelectItem key={t.id} value={String(t.id)}>
            <span className="flex items-center gap-2"><img src={badgeUrl(t.code)} alt="" className="size-4" />{t.name}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
