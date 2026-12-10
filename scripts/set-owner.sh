#!/usr/bin/env bash
# Set or change the app owner. Usage: SUPABASE_DB_URL=postgresql://... scripts/set-owner.sh you@gmail.com
# The owner must sign in with Google using this email. Re-run any time to hand ownership to someone else.
set -euo pipefail
email="${1:?usage: set-owner.sh <email>}"
: "${SUPABASE_DB_URL:?set SUPABASE_DB_URL to the Postgres connection string}"
echo "select private.set_owner_email(:'email');" | psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -v email="$email"
