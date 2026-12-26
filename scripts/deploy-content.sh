#!/usr/bin/env bash
# Deploys the automated content pipeline functions and stores their secrets.
# Run once in your own terminal (needs the Supabase CLI logged in: `npx supabase login`).
#
#   AI_API_KEY=...  YOUTUBE_API_KEY=...  scripts/deploy-content.sh
#
# AI_PROVIDER: gemini (default) | anthropic | openai (OpenAI-compatible, e.g. xAI Grok; set AI_BASE_URL/AI_MODEL)
# Keys are optional here: without AI_API_KEY the stock list keeps the feed supplied; without YOUTUBE_API_KEY the
# YouTube sources are skipped.
set -euo pipefail
REF="${SUPABASE_PROJECT_REF:-hwkpcpuuousphqzsxjdg}"
cd "$(dirname "$0")/.."

args=()
[ -n "${AI_API_KEY:-}" ]       && args+=("AI_API_KEY=$AI_API_KEY")
[ -n "${AI_PROVIDER:-}" ]      && args+=("AI_PROVIDER=$AI_PROVIDER")
[ -n "${AI_MODEL:-}" ]         && args+=("AI_MODEL=$AI_MODEL")
[ -n "${AI_BASE_URL:-}" ]      && args+=("AI_BASE_URL=$AI_BASE_URL")
[ -n "${YOUTUBE_API_KEY:-}" ]  && args+=("YOUTUBE_API_KEY=$YOUTUBE_API_KEY")
[ -n "${RESEND_API_KEY:-}" ]   && args+=("RESEND_API_KEY=$RESEND_API_KEY")   # emails in-app feedback to the owner
[ -n "${FEEDBACK_FROM:-}" ]    && args+=("FEEDBACK_FROM=$FEEDBACK_FROM")
[ -n "${FEEDBACK_TO:-}" ]      && args+=("FEEDBACK_TO=$FEEDBACK_TO")
if [ ${#args[@]} -gt 0 ]; then npx supabase secrets set --project-ref "$REF" "${args[@]}"; fi

npx supabase functions deploy content-collect content-write feedback-mail --project-ref "$REF" --no-verify-jwt
echo "Done. Check it: select * from public.content_sources; (last_fetched_at fills in within 10 minutes)"
