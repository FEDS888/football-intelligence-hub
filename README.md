# FEDS: Football Elite Data Systems

FEDS is a football analytics platform built by a six-person team. It has three layers:

1. **Public stats:** results, tables, fixtures and detailed team and player statistics (Premier League first, plus Nations League).
2. **Profiles and predictions:** player and coach profiles, match and fantasy predictions, a what-if lineup simulator and fantasy advice.
3. **Club office:** recommends the players and coaches that fit a club's system, DNA and budget, and shows the positions each club needs.

The interface is bilingual (Arabic / English).

## Stack

TypeScript, React, TanStack Start, Vite, Tailwind CSS, Supabase (PostgreSQL), GitHub Actions. Football data comes from the public FPL API and ESPN feeds. AI analysis uses Google Gemini or Anthropic Claude through server functions.

## Development

Requires Node.js and npm.

```sh
git clone https://github.com/FEDS888/football-intelligence-hub.git
cd football-intelligence-hub
npm install
cp .env.example .env   # then fill in your own keys; never commit .env
npm run dev
npm test
```

Set exactly one AI key in `.env` (`GEMINI_API_KEY` or `ANTHROPIC_API_KEY`) and the Supabase variables. Keys stay on the server and must never be committed.
