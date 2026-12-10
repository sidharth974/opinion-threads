# Opinion Threads

Owner publishes poll prompts; members vote, then discuss in threaded chat (with image/video). Members are
anonymous by default; the owner can always see real identity. Owner gets insights + a discussion brief (top comments per side).

## Stack
- **Backend:** Supabase — Postgres (RLS, SECURITY DEFINER RPCs, triggers), Auth (Google + Apple), Storage (`thread-media` private, `prompt-media` public), Realtime, `pg_cron` + `pg_net`, Deno Edge Functions.
- **Mobile (`apps/mobile`):** Expo SDK 58 / React Native 0.88 / React 19 / TypeScript, Expo Router (`src/app`, typed routes), TanStack Query, supabase-js, lucide icons, Inter font. Custom theme (no UI kit) lifted 1:1 from `mvp-screens.html`.
- Layout: `apps/mobile/src/{app,components,features,lib,lib/api,providers,theme,types}`, `supabase/{migrations,functions}`, `docs/DEPLOY.md`. DB types are hand-written in `src/types/db.ts` (keep in sync with migrations).

## Run
- Backend + cron + secrets: see `docs/DEPLOY.md`.
- App: `cd apps/mobile && cp .env.example .env.local && npm install && npx expo start` (needs a dev build for Apple/Google sign-in + push; Node >= 22.13).
- Checks: `npm run typecheck`, `npx expo lint`, `npm test` (pure-logic jest tests in `src/lib/__tests__`).
- Owner: `select private.set_owner_email('you@gmail.com');` (must sign in with Google).

## Architecture
- Clients never write tables directly. Only RPCs write (`cast_vote`, `post_thread`, `toggle_upvote`, `owner_create_prompts`, `owner_set_*`, …, in `0005_rpcs.sql`);
  triggers (`0002`) enforce stance, authorship, depth ≤ 4, counters, vote cooldown, prompt state machine.
- Reads go through views: `feed_prompts`, `thread_feed` (anonymity enforced here), `prompt_insights_view`; RPCs `get_prompt_insights`, `get_vote_timeseries`, `owner_dashboard_stats`, `owner_list_users`, `owner_list_reports`.
- Media: `create_media_slot` → upload to returned path → `media-finalize` fn → attach via `post_thread` / `owner_create_prompts`.
- Realtime: subscribe to identity-free `thread_events` + `prompts`; refetch rows from `thread_feed`.
- Scheduling: `pg_cron` runs `private.tick()` each minute (publishes due prompts, triggers `send-push`).
- `supabase/` is duplicated at `opinion-threads/supabase/` (identical copy, likely accidental). Root `supabase/` is canonical.

## Screen status (mockup: `./mvp-screens.html`)
| Screen | Status | Files |
|---|---|---|
| 1 Login (Google + Apple) | done (untested on device) | `app/login.tsx`, `lib/auth.ts`, `providers/auth-provider.tsx` |
| 2 Live prompt feed | done (untested on device) | `app/(user)/index.tsx`, `components/prompt-card.tsx`, `lib/api/feed.ts` |
| 3 Poll + threaded chat, image/video | done (untested on device) | `app/prompt/[id].tsx`, `components/{comment,comment-input,poll-bars,media-view}.tsx`, `lib/media.ts`, `lib/api/threads.ts` |
| 4 Profile (anonymity, theme, push) | done (untested on device) | `app/(user)/profile.tsx`, `theme/theme-provider.tsx` |
| 5 Owner dashboard + View as User | done (untested on device) | `app/(owner)/index.tsx`, `providers/profile-provider.tsx` (`viewAsUser`) |
| 6 Prompt composer + scheduler | done (untested on device) | `features/composer.tsx`, `app/(owner)/compose-tab.tsx`, `app/compose.tsx` (edit) |
| 7 Insights + discussion brief (top-upvoted comments per side, no AI) | done (untested on device) | `app/(owner)/insights.tsx`, `lib/insights.ts`, `useTopComments` in `lib/api/owner.ts` |
| 8 Users & moderation | done (untested on device) | `app/(owner)/users.tsx`, `lib/api/owner.ts` |

Never run on a device/simulator or against a live Supabase project: verified only by typecheck, lint, jest, and `expo export` bundling (iOS+Android). Edge functions are unverified (no Deno here).

Additions beyond the mockup (needed for a shippable app): category field + feed filter chips, "Voting closes" + "Publish immediately" in composer, edit/cancel of scheduled prompts, drafts/live lists on dashboard, report/edit/delete/hide/ban in threads, banned + profile-error screens, delete-account (App Store), push registration, "Exit preview" chip for owners in View-as-User.

## Key decisions
- Anonymous handles by default (`Quiet Falcon 4821`); `thread_feed` hides author for non-owners; owner always gets `author_id`.
- Exactly one owner (unique index); owner identity set by email + Google provider.
- Scheduling modes: **Draft / Once / Repeat** — Repeat = `owner_create_prompts` with `p_times[]` (≤ 60), sharing a `series_id`.
- Theme: `system` | `dark` | `light` (default `system`), stored in `profiles.theme_pref`.
- Votes changeable (cooldown + cap); comment stance mirrors current vote; vote required to comment (configurable in `app_config`).

## Open items
- Create Supabase project, configure providers, deploy functions (docs/DEPLOY.md); `eas init` for the push projectId.
- First on-device pass (iOS + Android) and fix visual diffs vs the mockup; replace generated app icon/splash.
- Deploy-time: no pgTAP/SQL tests exist (`supabase/tests` empty); no E2E tests.
- `opinion-threads/` (repo subfolder) is an accidental duplicate of the root tree; safe to delete.
