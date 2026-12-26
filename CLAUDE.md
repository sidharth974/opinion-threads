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
  Configurable any time: `SUPABASE_DB_URL=... scripts/set-owner.sh <email>` (stored in `private.config`, not hard-coded).

## Architecture
- Clients never write tables directly. Only RPCs write (`cast_vote`, `post_thread`, `toggle_upvote`, `owner_create_prompts`, `owner_set_*`, …, in `0005_rpcs.sql`);
  triggers (`0002`) enforce stance, authorship, depth ≤ 4, counters, vote cooldown, prompt state machine.
- Reads go through views: `feed_prompts`, `thread_feed` (anonymity enforced here), `prompt_insights_view`; RPCs `get_prompt_insights`, `get_vote_timeseries`, `owner_dashboard_stats`, `owner_list_users`, `owner_list_reports`.
- Media: `create_media_slot` → upload to returned path → `media-finalize` fn → attach via `post_thread` / `owner_create_prompts`.
- Realtime: subscribe to identity-free `thread_events` + `prompts`; refetch rows from `thread_feed`.
- Scheduling: `pg_cron` runs `private.tick()` each minute (publishes due prompts, triggers `send-push`).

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
- Exactly one owner (unique index); owner identity set by email + Google provider. Weekly **Spotlight** guests (`0014`, rules in `docs/PRODUCT.md`) can publish one prompt each but never get owner powers.
- Scheduling modes: **Draft / Once / Repeat** — Repeat = `owner_create_prompts` with `p_times[]` (≤ 60), sharing a `series_id`.
- Theme: `system` | `dark` | `light` (default `system`), stored in `profiles.theme_pref`.
- Votes changeable (cooldown + cap); comment stance mirrors current vote; vote required to comment (configurable in `app_config`).

## Open items
- Create Supabase project, configure providers, deploy functions (docs/DEPLOY.md); `eas init` for the push projectId.
- First on-device pass (iOS + Android) and fix visual diffs vs the mockup; replace generated app icon/splash.
- Deploy-time: no pgTAP/SQL tests exist (`supabase/tests` empty); no E2E tests.

## Added after the MVP screens (all `0009`–`0014`, untested on device)
- **Attachments:** `+` menu (photo/video/file); files are allow-listed + content-checked in `media-finalize`; limits in `app_config` (10 MB image, 50 MB video, 25 MB file) with a size popup (`lib/media.ts`, `lib/file-types.ts`).
- **Profile & onboarding:** gender/age/bio/interests/avatar columns (private except avatar for non-anonymous authors), first-run `app/onboarding.tsx`, `app/edit-profile.tsx`, animated Noto-emoji avatars (`components/animated-emoji.tsx`, `lib/emoji.ts`).
- **Reactions:** upvote = like, `thread_reactions` + `react_thread` (10 reactions incl. dislike), optimistic `useReact`.
- **Notifications:** `notifications` table, `my_notifications` view, bell + `app/notifications.tsx`, personal pushes via `send-push`.
- **Spotlight (guest owners):** `spotlights`, hourly `private.spotlight_tick()`, `spotlight_create_prompt`, `app/spotlight.tsx`, feed banner, "Guest host" tag.
- **Themes:** Slack-style accent themes (`theme/tokens.ts` `accentThemes`), stored in `profiles.accent_theme`.
- **Delivery:** `.github/workflows/mobile-update.yml` publishes OTA updates on push; native changes need a new build + `version` bump.
- Not built: live streaming (needs a video provider), SQL/E2E tests.

## Added in `0015`/`0016`
- **Themes:** the original seven accent themes plus a small System/Light/Dark toggle (`ModeToggle` in `features/profile-form.tsx`); the Catppuccin experiment was reverted in `0016`. The picker uses preview tiles.
- **Streaks:** `get_my_streak()` RPC, daily `private.streak_tick()` cron (keep-alive nudges + milestones as `streak` notifications), `components/streak.tsx`: animated flame chip in the feed app bar (tap for a sheet) and a profile card.
- Media tiles use each file's own aspect ratio (`mediaRatio`, contained not cropped); prompt media shows on the thread screen; animated sliding tab indicator in `components/ui/tab-bar.tsx`.
- **Marketing site (`docs/`, GitHub Pages):** light theme with the app's tokens, self-hosted Inter, inline Lucide icons. Edit `docs/src/*.html` and `docs/style.css`, then run `node scripts/build-site.mjs` to regenerate `docs/index.html` and `docs/privacy.html`.
- **Editing live prompts (`0017`):** owner taps a "Live now" row for Edit (title/context/category; options stay locked), Open thread, or Close voting now (archives). Edits set `prompts.edited_at`, surfaced as an "Edited" tag in `feed_prompts`.
- **APK update prompt:** `lib/app-update.ts` (Android, release builds) checks the latest GitHub release on launch/foreground and shows a themed "Update available" dialog linking to the APK (snoozed 24 h per version). Publish releases as `vX.Y.Z` with one `.apk` asset; keep `app.json` version in step.

## App tour + light default (`0019`, JS-only/OTA)
- Default theme is **light** (`ThemeProvider` default + `0019_default_light_theme.sql`: column default and existing `system` rows → `light`).
- **Guided tour:** `providers/tour-provider.tsx` (coachmark overlay with Next/Back/Skip anchored on the real icon via `TourTarget`/`useTourTarget` + `measureInWindow`; steps auto-skip when a target is missing; navigates between feed/profile/thread). Separate user and owner step lists. Shown once per account after sign-in (`ot.tour_done.<uid>` in AsyncStorage, `offer()` from feed/dashboard); replay from Profile → "Take the app tour". `Body` registers its scroller via `lib/tour-scroll.ts`. The welcome tour is unchanged.
- **Avatars (DiceBear):** `lib/avatar.ts` (styles Portrait/Sketch/Critter/Shapes — all CC0) renders via `SvgXml`; stored in `profiles.avatar_emoji` as `db:<style>:<seed>` (≤16 chars, parse/encode in `lib/avatar-code.ts`); `avatar_color` is the background. Legacy emoji values still render as animated emoji. No handle-based default is emoji any more: unset avatars use a Portrait seeded by the handle. JS-only (react-native-svg already in the build).
- **Site avatars:** `node scripts/make-site-avatars.mjs` regenerates `docs/avatars/*.svg` (same DiceBear styles as the app); the site has avatar-picker and app-tour phone mock-ups, then rebuild with `node scripts/build-site.mjs`.
- **Motion:** `components/ui/motion.tsx` (`APressable` + `useSquish` press anticipation/overshoot, `useBump` squash-and-stretch, `FadeRise` staggered entry). Used by `Button`, `Chip`, poll bars (animated fill + vote bump), feed cards, and `Sheet` (spring slide-up). Site: "Motion pass" block at the end of `docs/style.css`.

## Member features (`0020`, apply the migration BEFORE shipping the OTA)
- **Suggest a prompt:** `prompt_suggestions` + `suggestion_votes`, RPCs `suggest_prompt` (3/day, 5 pending), `toggle_suggestion_vote`, `withdraw_suggestion`, owner `owner_review_suggestion` (approve → creates a DRAFT prompt, notifies the author, kind `suggestion`). View `suggestions_view` (author only visible to owner). UI: `app/suggest.tsx`, Explore → Ideas, owner dashboard "Prompt ideas".
- **Changed my mind:** just a new reaction id `mind` (🧠) in `thread_reactions`/`REACTIONS`; counts feed stats/badges.
- **Predictions:** `predictions`, `submit_prediction` (before voting only), view `my_predictions`; scored in `get_my_stats()` once the prompt is closed (winner = top option, ties count).
- **Bookmarks:** `prompt_bookmarks`, `toggle_bookmark`, view `my_bookmarks`; bookmark + share buttons in the thread app bar; `app/activity.tsx` (Saved / My votes / Comments).
- **Stats, level, badges:** `get_my_stats()` RPC; XP/levels/badges computed in `lib/progress.ts` (tested); `components/stats-card.tsx` on Profile.
- **Leaderboard:** `weekly_leaderboard()`; opt-in via `profiles.show_on_leaderboard` (default off); you always see your own row.
- **Explore tab** (`app/(user)/explore.tsx`): Ideas / Results (closed prompts; thread shows "Best arguments") / Leaders. Hooks in `lib/api/community.ts`.
- Not built (needs deeper RLS/trigger work): private rooms, steelman mode.
- SQL was verified on a throwaway local Postgres (all migrations 0001–0020 + a smoke test of the new RPCs); not yet applied to the live project.

## GIF comments (`0021`)
- Tenor's API was shut down on 2026-06-30, so GIFs use **GIPHY** (`lib/api/gifs.ts`, `components/gif-picker.tsx`, starts on Indian-reaction searches; "Powered by GIPHY" is required).
- The picker only appears when `app_config.gif_api_key` is set: `update public.app_config set value = to_jsonb('KEY'::text) where key = 'gif_api_key';` (client keys are public by design; get one at developers.giphy.com and apply for production access).
- `threads.gif_url/gif_width/gif_height` (URL must match `media*.giphy.com`, enforced by CHECK + `post_thread_gif`); a comment can be GIF-only. We store the 200px-wide rendition to keep mobile data low.
- **Site (member features + GIF):** Explore, predict+GIF thread and level/badges phone mock-ups in `docs/src/index.html`, new feature cards, and privacy updates (suggestions, bookmarks, predictions, leaderboard opt-in, GIPHY as a processor).
- **Tour coverage:** the user tour now includes Explore (Suggest, tabs), Level/badges, My activity, Predict, Save/share and the GIF button (steps auto-skip when a target isn't on screen, e.g. Predict after voting). Existing users who finished the tour only see new steps via Profile → "Take the app tour".
- **Site carousel** auto-scrolls (`docs/site.js`): ~38 px/s, pauses on hover/touch/focus, loops back to the start, is full-bleed (edge to edge), and is off for reduced-motion users.
- **Site layout:** fully fluid/full-screen (`.wrap{max-width:none}` with `--pad:clamp(20px,5.5vw,120px)`; carousel `--edge` uses the same var); hero is two columns only ≥821px; extra zoom at ≥1500/2000px; `.prose` (privacy) stays 860px for readability.
- **Tour is now short (Instagram-style):** user tour = 4 feed-only steps (prompt, streak, Explore tab, Profile tab; no screen jumps); owner tour = 4 steps. The long per-feature steps were removed (target registrations remain harmless). Replay from Profile → "Take the app tour".
- **Clickable owner stat tiles (`0022`, applied live):** dashboard KPIs (Votes today / Active users / Comments / Scheduled) and the Insights Votes / Active users tiles open `app/stat-list.tsx` (full lists with real identities via owner-only RPC `owner_stat_list(kind, prompt_id, limit, offset)`; Scheduled lists all scheduled prompts and taps through to edit). Hook `useOwnerStatList` in `lib/api/owner.ts`.
- **Profile decluttered:** header (avatar, name, Edit profile) + one level/streak summary card + a single grouped list of rows (Stats and badges, My activity, Privacy, Appearance, notifications switch). Stats/badges, Privacy (name toggle, preview, new handle) and Appearance (mode + accent themes) open as bottom `Sheet`s. Edit profile shows the avatar with a "Change avatar" button opening the picker in a sheet.

## 1.3.0 native release (new APK required; JS alone can't reach it)
- **In-app updater:** `lib/app-update.ts` + `components/update-banner.tsx` (mounted in `app/_layout.tsx`). Finds the latest GitHub release `.apk`, shows an update card (Update / Later), downloads in-app with a progress bar (`expo-file-system/legacy` `createDownloadResumable`, cached as `ot-update-<tag>.apk`, size-verified), then opens Android's installer via `expo-intent-launcher` (`VIEW` + `getContentUriAsync`). Android always needs one confirm tap; `REQUEST_INSTALL_PACKAGES` is in `app.json`. The file is kept if the user cancels, so "Install" works again instantly. Old builds (≤1.2.2) still use the previous browser-download dialog until they update once manually.
- **Animated avatars:** 9 DiceBear 11 styles (CC0): codes `ma mt ms mm mp mg mb mc md` (`ANIMATED_STYLE_CODES` in `lib/avatar-code.ts`). DiceBear 11 is installed under the alias `dicebear-core11` (+ `@dicebear/styles`) next to the v9 core used by the 16 static styles, so existing avatars are unchanged. Animation is CSS inside the SVG, which react-native-svg can't play, so `components/moving-avatar.tsx` shows it in a script-free `react-native-webview` over the static drawing. `<Avatar animate>` is used only on the profile header, edit-profile and the picker preview; everywhere else (lists, comments) they render still. Builds before 1.3.0 don't know these codes and show the default avatar for them.
- `eas.json` preview profile now has `autoIncrement: true` (Android versionCode), `app.json` version is 1.3.0 (new OTA runtime).
- **Release steps:** `npx eas-cli build --profile preview --platform android`, download the APK, `gh release create v1.3.0 <apk> --title "Opinion Threads 1.3.0 (Android)"`. Create it as a draft first (drafts are invisible to the in-app `releases/latest` check), then publish.

## Automated content pipeline (`0023`, applied live; functions need deploying with `scripts/deploy-content.sh`)
- Tables `content_sources/items/drafts/stock` (RLS on, no client access), `prompts.cover_url/cover_credit/video_id/source_name/source_url/auto_kind` (cover hosts are CHECK-restricted to YouTube thumbnails, Wikimedia, Pexels, Unsplash), `feed_prompts` exposes them. Settings: `app_config.content_*` (enabled, auto_publish, daily_cap 10, min gap 45 min, quick polls close after 24 h, throttle to 4/day if recent polls average < 15 votes, blocked words).
- `private.content_publish_due()` runs each tick: spaced publishing, first poll of the IST day is `daily` (push + inbox notification), the rest are `quick` (no notification, trigger `prompts_notify`). Falls back to `content_stock` if nothing was posted for 24 h.
- Edge functions `content-collect` (10 min) and `content-write` (hourly, Gemini/Anthropic/OpenAI-compatible via `AI_PROVIDER`); pure logic in `supabase/functions/_shared/content.ts` (tested by `supabase/tests/content.test.ts`, run with `npx tsx`).
- App: `components/prompt-cover.tsx` (credited thumbnail, inline YouTube embed in the thread via WebView, or a designed category card), `app/content-queue.tsx` (owner: pause, daily cap, queue with Reject, sources on/off), entry card on the owner dashboard.

- **Media for text-feed polls (0024 + `_shared/images.ts`):** the AI also returns a generic `image_query`; when an item has no video thumbnail the writer attaches a credited free-licence photo (Pexels if `PEXELS_API_KEY` is set, else Wikimedia Commons CC/PD; thumbs rewritten to `upload.wikimedia.org`). Video items are ranked first within each category. Sources added in `0024` (independent Indian news Hindi+English, comedy, Hindi Google News per category, family channels); new `News` category with neutral-issue-only rules. Polls from Hindi sources are written in English/Hinglish.

- **Feed/video redesign (OTA, `0025`):** Instagram-style edge-to-edge posts (`components/prompt-card.tsx`, feed list has no side padding, 8px gaps); Material-style choice rows in `components/poll-bars.tsx` (radio circle -> check, bar fills behind, bold %). `components/video-player.tsx`: YouTube IFrame API with `controls=0` and our own controls (tap to play/pause, scrub, mute, open on YouTube), sized by `video_short` (Shorts portrait capped at 62% of screen height, others 16:9). `video_short` is set by `content-collect` (a Short stays on `/shorts/<id>`, normal videos redirect to `/watch`) and copied draft -> prompt by `content_publish_due`; existing rows were backfilled. Player runs in an iframe on an https origin (fixes YouTube error 153). Collector/writer changes need `scripts/deploy-content.sh`.

- **One player UI everywhere (OTA):** `components/player-chrome.tsx` (tap play/pause, glass centre button, time pill, mute, thin scrub line, auto-hide) is shared by `video-player.tsx` (YouTube IFrame API, controls=0; Shorts load in a landscape frame cropped to the portrait picture so YouTube's Shorts overlay never shows) and `native-video.tsx` (expo-video, for member-uploaded files via `MediaView`). Feed autoplay: `(user)/index.tsx` tracks the first >=60%-visible post with a video (`activeId`) and plays it muted; the thread autoplays with sound. Discuss on a post opens `components/discuss-sheet.tsx` (read-only top comments + a banner: vote/join -> opens the full thread). `Card bleed` = edge-to-edge (Profile, Explore).
- **Shorts only from YouTube:** landscape videos always show YouTube ads and an 'Up next' end screen in any embed (not removable), so `content-collect` keeps only Shorts unless `YT_SHORTS_ONLY=false`; the player shows the thumbnail as a poster before start and after the end. Member-uploaded videos (any shape) use `native-video.tsx` and never show ads.

- **0026 (applied live):** auto-posting had stalled 13 Dec because a >120-char `cover_credit` violated a CHECK and aborted `private.tick()` every minute. Publisher now truncates credit/validates cover host, and `tick()` isolates the content step (poison draft gets rejected). Writer also caps credit at 120.

## 1.3.x OTA feature drop (`0027`–`0031`, applied live)
- **Background article:** `prompts.article` / `content_drafts.article` (≤3000 chars); the AI writes a 3-paragraph neutral explainer (context / why some say yes / why others no) with each poll; `components/article-card.tsx` shows it above the poll ("Before you vote · N min read"), the feed card links to it; owners edit it in the composer (`owner_set_article`).
- **Health + watchdog:** `owner_content_health()` feeds a status card on Auto content; `private.content_watchdog()` (hourly) alerts the owner via a `system` notification when nothing posted for 12 h or the publisher fails 3×.
- **Feed:** search, Trending / Heated sorts (`is_heated` = ≥10 votes and leader <58%, a flag only), "✨ For you" chip from profile interests (`lib/localize.ts`), `app/watch.tsx` full-screen vertical pager for video polls.
- **Hindi (opt-in):** `profiles.language`, `prompts.i18n.hi` written by `content-write` (validated; dropped, not the poll, when off); `useLocalized()` swaps title/body/options/article.
- **Notifications:** `private.result_notifications()` ("Your side won…", hourly) and `private.weekly_digest()` (Sun 12:00 IST).
- **Auto-moderation (`0031`):** trigger hides comments matching `app_config.moderation_words` and opens a report for the owner.
- **Share:** `docs/p.html?id=<prompt>` landing page opens `opinionthreads://prompt/<id>` (no App Links yet).
- **Tests:** `supabase/tests/pipeline.sql` (rolled-back regression for the 13 Dec stall); `content.test.ts` covers article/Hindi.
- Throttle note: `content_min_avg_votes` (15) caps auto-posts at 4/day while recent polls average fewer votes.
- Edge functions (`content-write`/`content-collect`) must be redeployed (`scripts/deploy-content.sh`) for the article/Hindi/Shorts-only changes to take effect; the DB side is already live.

## 1.4.0 (native: adds `expo-sharing`; `0032` applied live)
- **Steelman:** `threads.is_steelman`, RPC `post_steelman` (stance must differ from your vote; trigger enforces), `components/steelman-sheet.tsx`, "🧠 Steelman" tag on comments (`thread_feed.is_steelman`).
- **Appeals:** auto-hidden comments notify the author; the author taps "Appeal" on the removed row → `appeal_thread` → an open report whose details start with `APPEAL:` (owner sees it in Users and moderation with Restore). Restoring notifies the author (`threads_notify_restored`).
- **Follow topics:** `profiles.followed_topics` (Profile → Topics I follow); feeds the "✨ For you" chip (falls back to mapped interests).
- **Share card:** `components/share-card.tsx` renders an SVG poster, exports a PNG via `Svg.toDataURL`, shares through `expo-sharing` (needs the native build). Share menu: image or link (`docs/p.html?id=`). Android App Links are NOT set up (needs `/.well-known/assetlinks.json` at the root of the github.io user site, which this project-pages repo can't serve).
- **Weak sources:** `private.source_quality()` (Mon 12:10 IST) pauses sources with ≥6 polls in 21 days averaging <2 votes and notifies the owner.
- **Error log (instead of Sentry):** `lib/error-reporter.ts` hooks the global handler → `report_client_error` → `client_errors`; owner screen `app/app-errors.tsx`. Native crashes are not captured (needs Sentry/Crashlytics + a DSN).
- **Tests:** `lib/__tests__/features.test.ts`; Maestro flows in `apps/mobile/.maestro` (unverified, need a signed-in device).

## In-app feedback (`0033`, JS-only on 1.4.0)
- Profile → "Send feedback" (`app/feedback.tsx`: kind, 1-5 stars, message) → RPC `submit_feedback` (5/day/user) → `app_feedback`, an owner inbox notification ("New feedback", opens `app/feedback-inbox.tsx`) and a call to edge function `feedback-mail`.
- Email: `supabase/functions/feedback-mail` sends via **Resend** when the secret `RESEND_API_KEY` is set (`FEEDBACK_FROM`, `FEEDBACK_TO` optional; default recipient = the owner's account email; with the default `onboarding@resend.dev` sender Resend only delivers to the Resend account's own email). A 10-minute cron sweep retries unsent rows. Deploy with `RESEND_API_KEY=... scripts/deploy-content.sh`.
- Owner can switch the form off (`app_config.feedback_enabled`, toggle at the top of the Feedback inbox).
