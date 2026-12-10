# Deploying Opinion Threads

## 1. Supabase project
1. Create a project. Enable the `pg_cron` and `pg_net` extensions (Database → Extensions).
2. `supabase link --project-ref <ref>` then `supabase db push` (applies `supabase/migrations/0001–0007`).
3. Auth → Providers: enable **Google** and **Apple**. Add redirect URLs `opinionthreads://auth-callback`
   (and your dev-client URL). Apple needs a Services ID + key for the Android web flow; iOS uses the native sheet,
   so add the app bundle id (`com.opinionthreads.app`) to Apple's "Authorized Client IDs".
4. Designate the owner (they must sign in with this Google address): SQL editor →
   `select private.set_owner_email('you@gmail.com');`
   Or from a terminal: `SUPABASE_DB_URL=postgresql://... scripts/set-owner.sh you@gmail.com`. Safe to re-run to hand ownership to someone else.

## 2. Cron → edge functions
```sql
insert into private.config values
  ('functions_url',    'https://<ref>.supabase.co/functions/v1'),
  ('functions_secret', '<long random string>')
on conflict (key) do update set value = excluded.value;
```
Then set the same string as a function secret and the others:
```
supabase secrets set CRON_SECRET=<same random string> \
  [EXPO_ACCESS_TOKEN=<expo token>]
supabase functions deploy media-finalize media-cleanup send-push delete-account
```
`send-push` and `media-cleanup` are called by pg_cron (JWT verification is off in `supabase/config.toml`; they check `x-cron-secret`).

## 3. Mobile app (`apps/mobile`)
1. `cp .env.example .env.local` and set `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
2. `eas init` (writes `extra.eas.projectId` into app.json; **required for push notifications**), then
   `eas build --profile development --platform ios|android` — Apple/Google sign-in and push need a dev build, not Expo Go.
3. Node ≥ 22.13 is required by Expo SDK 58.
4. Before store submission: replace the generated icon/splash in `assets/images`, set the real bundle id / package,
   and publish a privacy policy URL (the app collects email, name, votes, comments, uploaded media).

## 4. Smoke test
Sign in as owner → Compose a prompt with "Publish immediately" → sign in on a second account → vote, comment with an image,
upvote, report → as owner open Users to hide/ban → Insights (Discussion brief shows the top comments per side).

## 4. Automatic updates (commit → phone)
- Pushing to `main` with changes under `apps/mobile/` runs `.github/workflows/mobile-update.yml`: typecheck, lint, tests, then `eas update --channel preview`. Installed builds download the update and reload into it the next time the app is brought to the foreground (`src/lib/updates.ts`).
- One-time setup: create an Expo access token (expo.dev → Account settings → Access tokens) and add it to the repo as the `EXPO_TOKEN` secret (`gh secret set EXPO_TOKEN`).
- Only the **`preview`** (and `production`) builds receive updates; the `development` build uses Metro instead. Build once with `npx eas-cli build --profile preview --platform android` and install that APK.
- OTA updates carry JavaScript and assets only. Anything native (new native packages, `app.json` plugins/permissions, Expo SDK upgrade) needs a new build. Bump `version` in `app.json` when you do, since updates only apply to builds with the same `version` (`runtimeVersion` policy `appVersion`).
- Public client values (`EXPO_PUBLIC_*`) are set in `eas.json` (builds) and the workflow (updates); `.env.local` is only for local dev.
