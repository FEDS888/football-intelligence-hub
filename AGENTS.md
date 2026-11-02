<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules (FEDS)
- Football data comes from the public Fantasy Premier League API via server functions in `src/lib/fpl.functions.ts` (cached in memory); never call it from the browser (CORS).
- AI analysis (player/coach/club/chips) lives in `src/lib/ai.functions.ts` using `@lovable.dev/ai-gateway` JSON responses, grounded with FPL data assembled server-side.
- Match predictions and the league table are pure functions in `src/lib/predict.ts`; fantasy squad optimizer in `src/lib/fantasy.ts` — both covered by `src/test/feds-logic.test.ts`.
- UI is bilingual (ar default, RTL / en) via `src/lib/i18n.tsx`; add every new UI string to its dictionary.
