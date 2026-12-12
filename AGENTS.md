## Project rules (FEDS)
- Football data comes from the public Fantasy Premier League API via server functions in `src/lib/fpl.functions.ts` (cached in memory); never call it from the browser (CORS).
- AI analysis (player/coach/club/chips) lives in `src/lib/ai.functions.ts` using JSON responses from Gemini or Anthropic (our own key), grounded with FPL data assembled server-side.
- Match predictions/table (`src/lib/predict.ts`), fantasy optimizer + points model (`src/lib/fantasy.ts`, `src/lib/forecast.ts`) are pure functions covered by `src/test/feds-logic.test.ts`.
- Advanced stats (possession, passes, shots, fouls, heatmaps, distance) need a paid provider; the user declined connecting Sportmonks for now, so UI states those as unavailable.
- UI is bilingual (ar default, RTL / en) via `src/lib/i18n.tsx`; add every new UI string to its dictionary.
- football-data.org v4 service lives in `src/lib/footballApi.ts` as server functions reading `API_KEY` server-side; never expose that key via VITE_ env.
- International tournament feeds use server-only ESPN reads in `nations.functions.ts` and normalized, separately tested logic in `nations.ts`; never map international IDs to FPL players or invent unavailable metrics.
- Nations League position zones describe current table positions, not confirmed results; League C fourth-place outcomes require cross-group rankings.
- Team news (FPL injury flags before lineups, ESPN announced XIs ~1h before kick-off) adjusts upcoming-round forecasts via `src/lib/match-context.ts`; only add new model factors that improve the held-out walk-forward backtest (`scripts/backtest.ts`, see docs/accuracy.md).
