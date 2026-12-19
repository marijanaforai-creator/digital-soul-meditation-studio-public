# Digital Soul AI Studio

Premium audio-creation workspace for audiobooks, text-to-voice, music, meditation, podcasts and voice projects.

## Current status

The repository contains the initial Next.js dashboard and architecture foundation. Most studios are marked as coming soon. Voice Lab has a private, preview-only proof of concept; the public production workflows remain inactive.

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


## Private Voice Lab preview

Open `/voice-lab` from the dashboard. The generator stays locked unless the following server-side variables are configured in Vercel for Preview (or local .env.local):

- `ELEVENLABS_VOICE_ID`: existing authorized voice ID. Do not commit the real ID.
- `ELEVENLABS_API_KEY`: a separate restricted API key with Text to Speech permission and a small credit quota. Never put this key into a client form.
- `STUDIO_OWNER_ACCESS_CODE`: a randomly generated private code (24–256 characters). Set this independently of the provider key and enter it into the Voice Lab form. Do not share or commit the code.

Redeploy the preview after updating environment settings. The endpoint is disabled on Vercel Production, checks the owner code before calling the provider, accepts up to 1000 characters per request, and uses the server-configured voice with Eleven v3 for Serbian speech. Generated audio is not saved to a database; download it before leaving the page. Provider requests consume credits. This is not public-user authentication or durable application rate limiting; implement account authentication, a credit ledger, abuse protection and persistent projects before enabling for customers.

Mock API/security tests (Node.js 22.13+):
```bash
node --experimental-strip-types --test tests/voice-route.test.mjs
```

These tests do not use real credentials or generate paid audio.

## Membership preview

The `/paketi` page presents proposed FREE, BASIC and PRO tiers and a feature comparison. It is linked from the creator landing page and the dashboard. This is an informational proposal with no active registration, subscription checkout, prices, credit entitlement or public voice access. Confirm package contents and limits before connecting billing and enforcing plan entitlements.
