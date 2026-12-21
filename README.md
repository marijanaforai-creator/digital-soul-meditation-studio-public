# Digital Soul AI Studio

Premium audio-creation workspace for audiobooks, text-to-voice, music, meditation, podcasts and voice projects.

## Current status

The repository contains the initial Next.js dashboard and architecture foundation. Most studios are marked as coming soon. Voice Lab has a private, preview-only proof of concept; the public production workflows remain inactive.

## Stack

- Next.js 15 App Router
- React 19
- TypeScript
- Supabase Auth (email/password); database projects and credits planned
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

Open `/voice-lab` from the dashboard as the verified owner account. The generator stays locked unless the following server-side variables are configured in Vercel for Preview (or local .env.local):

- `ELEVENLABS_VOICE_ID`: existing authorized voice ID. Do not commit the real ID.
- `ELEVENLABS_API_KEY`: a separate restricted API key with Text to Speech permission and a small credit quota. Never put this key into a client form.
- `STUDIO_OWNER_USER_ID`: exact authenticated Supabase user UUID for the owner (only set after verifying ownership in Authentication > Users).
- `STUDIO_OWNER_ACCESS_CODE`: a randomly generated private code (24–256 characters). Set this independently of the provider key and enter it into the Voice Lab form. Do not share or commit the code.

Redeploy the preview after updating environment settings. The endpoint is disabled on Vercel Production, checks the owner code before calling the provider, accepts up to 1000 characters per request, and uses the server-configured voice with Eleven v3 for Serbian speech. Generated audio is not saved to a database; download it before leaving the page. Provider requests consume credits. This is not public-user authentication or durable application rate limiting; implement account authentication, a credit ledger, abuse protection and persistent projects before enabling for customers.

Mock API/security tests (Node.js 22.13+):
```bash
node --experimental-strip-types --test tests/voice-route.test.mjs
```

These tests do not use real credentials or generate paid audio.

## Membership preview

The `/paketi` page presents proposed FREE, BASIC and PRO tiers and a feature comparison. It is linked from the creator landing page and the dashboard. This is an informational proposal with no active subscription checkout, prices, credit entitlement or public voice access. Registration is introduced through Supabase Auth. Confirm package contents and limits before connecting billing and enforcing plan entitlements.

## Authentication preview

- Visitors see the public landing page and membership comparison; register at `/registracija` and sign in at `/prijava`. `/radni-prostor` requires verified Supabase Auth. The dashboard does not grant credits or enable public generation.
- Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Preview environment variables. Keep privileged Supabase keys and database passwords server-side; authentication does not require them.
- Configure Supabase Authentication > URL Configuration: use the stable preview branch URL as Site URL and allow its exact `/auth/confirm` URL for email confirmation. If necessary set `STUDIO_AUTH_ORIGIN` to the same URL (without a trailing path). By default PKCE email confirmation works in the browser where registration started.
- Optional cross-browser confirmation: set the Confirm signup email template link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`. The route supports both the default PKCE exchange and email token verification.
- The dashboard is protected by server-side user validation. The private Voice Lab additionally checks the configured owner user ID plus the original private access code. No public generation or billing is enabled.
- Supabase's built-in Auth user records are sufficient for sign-up. Persistent projects, credit ledger, RLS policies, lead storage and billing must be implemented and tested before enabling paid generation. The existing early-access lead SQL is independent and has not been applied by these changes.

## Private Meditation Studio preview

The owner can open `/meditation-studio` directly from the workspace. This restores the original meditation workflow: theme-based script generation, separate continuation/ending approval, explicit pause markers, target length (1/3/5/10/20/30 min), speech, instrumental AI music, user audio imports, echo/reverb, volume, fades and ducking, plus stereo PCM WAV export.

- Local uploads and mixing don't contact the AI providers. Text/voice/music generation requires the existing private access code and the relevant server-side key. Use a restricted ElevenLabs key with Text to Speech and Music access and a modest credit quota, and add a server-side OpenAI key for script writing. A key being configured does not guarantee a provider plan supports a feature.
- Generated voice uses the protected existing `/api/voice` endpoint (owner-only, fixed server-selected voice, max 1000 characters per request). Explicit silences are inserted locally; successfully decoded segments are cached in memory and included when saving the project locally. Importing recorded narration bypasses AI speech and doesn't interpret script markers.
- Music requests are limited to 30/60/120 seconds for private preview. The selected instrumental bed loops with an adaptive crossfade (up to 3 seconds) in longer mixes, skipping low-level intro/outro edges within bounded limits. The original source is retained. Music bypasses the voice compressor; optional speech ducking is gentle (28% gain reduction) and merges short pauses. Disable ducking for a steady bed. These controls cannot remove hiss or dropouts already present in the source recording. Target duration is a minimum; a longer recording is never truncated. Export is 44.1 kHz for up to 10 minutes, 32 kHz for longer projects to reduce memory usage; maximum combined duration is 35 minutes. Playback-rate adjustment also affects pitch. Echo reduction applies only to added spatial effects, not to echo baked into an input recording.
- Both AI providers are disabled in production and on non-owner accounts. No public credit ledger, billing, cloning of new voices, or cloud persistence is enabled yet.
- Test using `node --experimental-strip-types --test tests/*.test.mjs`. The tests do not contact paid providers. Verify actual playback, long exports and provider capabilities on the preview before opening the studio to customers.

### Serbian pronunciation controls

The private Voice Lab and Meditation Studio offer an editable pronunciation dictionary (per browser, stored in localStorage), separate spoken text, voice model selection and supported stability/delivery options. The original script is never modified by pronunciation corrections. Eleven v3 remains the default; Eleven v4 is optional and may be unavailable for a particular provider account or voice. Spelling and delivery hints are best-effort, not guaranteed accent control.

In Meditation Studio, choose sentence segmentation before generating if fine-grained corrections are needed. Select a segment, edit and save its spoken text, or explicitly regenerate just that segment. Other matching cached audio remains intact. Changing the model, segmentation, dictionary or source text can invalidate affected cache entries; matching current cache entries are stored in an explicitly saved local project. No live paid synthesis was used in automated tests.

### Unified private Voice Lab

Both private routes expose the complete meditation editor. Voice Lab additionally preserves the quick MP3 mode; switching its two modes keeps work in memory. Enter or paste narration into the single main text field (or insert the sample). AI script writing is optional and requires a separate OpenAI API key. The visible status explains any missing configuration or access code. Generate a dry WAV narration first, optionally correct individual segments, then produce the full music/effects mix using cached audio. No secret is exposed or public generation enabled. A reload discards unsaved in-memory changes; saved projects can be reopened from the local project list.

### Credit-saving music extension

The paid music generation duration stays at 30/60/120 seconds per request. The complete private studio can locally loop or trim that source to exactly 5 or 10 minutes, preview and export the extended WAV, and independently repeat the source to the end of any meditation (including 30 minutes). With repeat-to-end disabled, the chosen local duration or original source length sets the music stopping point; the fade-out is applied at that point. There are no new music-provider requests when extending, repeating or mixing. The original file remains available. Changing the source or extension duration clears the previous extended preview.


### Local projects and audio library (private studio)

Both private studio pages share a versioned IndexedDB database scoped by the authenticated owner and browser origin. Use the same stable preview URL and browser to access saved work. No Supabase migration, new cloud-storage service, or provider credits are required.

- Explicitly name and save a project (or save a copy); reopen or delete it with confirmation. It includes the script, draft, mix and voice settings, pronunciation overrides, original/imported/extended audio, matching generated speech segments, dry narration and final mix. Cached provider audio is saved in its original Blob format rather than re-synthesized. Save again after changes. The access code and API keys are never part of the snapshot. Version checks prevent a stale save from silently overwriting a newer copy.
- Name and add original or extended music, recorded or generated narration, and final mixes to the reusable library. Preview/download library audio and load music or narration into a new project without another provider request. Deleting a library item does not remove the independent saved project copy.
- This is browser-local storage, not encrypted cloud backup, sync, or public-user storage. Browser quota, site-data deletion, private browsing, origin changes, and device loss can affect access. Keep downloaded copies of important audio. Project and library deletion require confirmation. Cloud storage and entitlements remain separate future work.

### Audio timeline (private preview)

The shared meditation editor now shows the speech, music, explicit pauses and voice-processing lanes on a zoomable time scale. Speech timing uses the decoded audio where available and an explicitly labeled estimate otherwise. The waveform strips are summaries of decoded source audio; the music strip shows the original source, not a sample-accurate repeat visualization. The effects lane is an approximate processing range, not an independent effects audio track.

- Select an existing pause to change its length in seconds; the original speech text and matching cache keys remain unchanged. Select a spoken segment to open its existing pronunciation/preview control. Imported voice is shown as one clip.
- Set the music onset and optional absolute end in seconds, or place them at the timeline cursor. End 0 means automatic end. Repetition, fades, ducking and the meditation duration still apply; the same scheduling plan drives the mixer. Existing saved projects default to start 0 and automatic end. Re-render locally after a timing edit, and save the project to keep the settings.
- When the current mix is rendered, use the cursor/slider or ruler to seek and play it. An outdated mix must be rebuilt first. This version does not implement arbitrary drag/drop or independent sound-effect clips, audio trimming or a full DAW.

### Production presets and personal templates

The private shared editor includes eight built-in mixing presets: calm meditation, sleep preparation, affirmations, deep relaxation, visualization, self-reflection, morning focus and breathing/presence. These are editorial starting points, not measured mastering presets. Applying one updates local mix parameters and the default duration for newly inserted pauses; the existing script, generated speech cache, voice model, existing pause markers and audio sources remain untouched. The optional timing checkbox also applies the preset's target duration, music extension, repeat and placement. With the checkbox off those settings are preserved.

Use "Moji šabloni" to save a named configuration and reuse it later. Templates are stored in a separate, owner/origin-scoped IndexedDB database so the existing projects and audio database is unchanged. Only allowlisted mix settings and default pause are stored; no credential, script or audio is included. A saved template can be deleted independently of projects and audio. Applying a template does not call AI providers; generation of any missing audio remains separately charged by providers. This feature is currently in the private preview; customer access and quotas are not activated.

### Local microphone recording

Both private complete studios can record speech from the device microphone after explicit browser permission (HTTPS). Start, pause/resume, stop, preview and download the original, then explicitly accept it as the imported narration. Recording is limited to 30 active minutes and 80 MB for decoding; unsupported/oversized audio can be downloaded instead. Capture is local and never calls the AI services. The previous imported narration is only replaced after confirmation. Accepted narration uses existing local project/library storage and WAV mixing, and can be reused without credits. Browser support, microphone input quality and the actual audio are subject to device testing; no automatic denoising is applied.

### Local audio quality controls

Final mixing includes independent three-band voice/music EQ (±12 dB), opt-in peak normalization for the voice (target -6 dBFS before EQ, maximum +6 dB gain), and gentle high-pass / quiet-pause attenuation. Defaults are neutral, old projects retain their previous sound, and personal presets preserve these controls. Raw narration exports remain dry; the separate extended music export is also unchanged. No effects alter source recordings or consume provider credits. Microphone recording also supports direct mono PCM WAV via AudioWorklet up to 10 active minutes or the 80 MB limit; compressed recording still supports 30 minutes. Browser-produced unlaced Opus WebM packet gaps and PCM timing/capture interruptions are checked locally, with a warning rather than a guarantee of sound quality. Unsupported compressed containers are marked unchecked. Missing audio cannot be recovered; no user audio or diagnostics are uploaded.

### Privatna administracija (probna verzija)

Ruta `/admin` i API `/api/studio-admin` dozvoljeni su samo autentifikovanom
vlasničkom nalogu (`STUDIO_OWNER_USER_ID`), u Vercel preview okruženju grane
`feature/creator-landing-and-leads`. Potrebni su postojeći Supabase URL i
serverski `SUPABASE_SECRET_KEY` (postojeći naziv
`meditation_studio_credits` je podržan u toj probnoj grani). Ne izlagati
ključ klijentu. Nakon postojeće migracije `supabase/studio-credits.sql`,
pokrenuti `supabase/studio-admin.sql` u istom Supabase projektu; ona ne
dodaje niti oduzima kredite prilikom instalacije. Administratorska promena
traži cilj, razlog i potvrdu, a isti zahtev može se ponoviti bez dvostruke
korekcije. Proveriti istoriju pre pravljenja novog zahteva nakon prekida
ili ponovnog učitavanja stranice. Promene planova i kredita su testne; ne
uključuju naplatu ni pristup AI servisima za obične naloge.
