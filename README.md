# Digital Soul AI Studio

Premium audio-creation workspace for audiobooks, text-to-voice, music, meditation, podcasts and voice projects.

## Current status

The repository contains the initial Next.js dashboard and architecture foundation. Studio cards are intentionally marked as coming soon; provider integrations and production workflows are not active yet.

## Stack

- Next.js 15 App Router
- React 19
- TypeScript
- Supabase (planned for authentication and database)
- Vercel (deployment target)

## Local development

1. Install Node.js and pnpm.
2. Copy `.env.example` to `.env.local`.
3. Add Supabase and provider credentials only when those integrations are configured.
4. Run:

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Security principles

- Never commit real API keys or secrets.
- Keep provider credentials on the server.
- Voice features must respect consent, identity rights and applicable laws.
- Credits and usage limits must be enforced server-side before paid generation is enabled.

## Roadmap

1. Authentication and user workspace
2. Supabase schema, projects and credit ledger
3. Audio Book Studio
4. Text to Voice and Voice Lab
5. Meditation, Music and Podcast studios
6. Audio editing, exports and billing
7. Owner administration and operational monitoring
