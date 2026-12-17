#!/usr/bin/env bash
# Publish MEHWAR to the worker that serves studyflow-nextgen.studyflow-omar.workers.dev.
#
# Order matters: the database and its schema exist before the worker that reads
# them, and the session secret exists before the first cookie is signed.
#
#   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=1c99afd0913dbcc55224314e713ae19a \
#   AUTH_SECRET=... ./scripts/deploy-worker.sh
#
# The token needs Workers Scripts:Edit, D1:Edit and Workers AI:Read on that one
# account. Create it for the deploy, then delete it in the dashboard.
set -euo pipefail

: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}"
: "${AUTH_SECRET:?set AUTH_SECRET to a long random string}"

DB_NAME="${DB_NAME:-sie-auth}"
CONFIG="${CONFIG:-wrangler.toml}"
WRANGLER="npx --yes wrangler@4"

echo "== 1/5 build the client and the worker bundle"
# The worker is a separate bundle from the Node server: `npm run build` builds
# the server and leaves edge-worker/worker.mjs stale, which is how a deploy
# once shipped the previous worker with an old build.json.
npx vite build
npx esbuild edge-worker/sie-worker.ts --bundle --format=esm --platform=neutral --target=es2022 \
  --outfile=edge-worker/worker.mjs
node scripts/stamp-build.mjs

# Refuse to deploy a bundle that does not carry this commit.
HEAD_SHA="$(git rev-parse HEAD)"
STAMPED_SHA="$(node -e 'process.stdout.write(require("./dist/public/build.json").commit)')"
if [ "$HEAD_SHA" != "$STAMPED_SHA" ]; then
  echo "build.json says $STAMPED_SHA but HEAD is $HEAD_SHA — refusing to deploy a stale build" >&2
  exit 1
fi
if ! grep -q "$(printf '%s' "$HEAD_SHA" | cut -c1-12)" dist/public/sw.js; then
  echo "sw.js does not carry this commit — the browser would never install it" >&2
  exit 1
fi
echo "   build.json and sw.js both carry $HEAD_SHA"

echo "== 2/5 database $DB_NAME"
DB_ID="$($WRANGLER d1 list --json 2>/dev/null | node -e '
  let raw = "";
  process.stdin.on("data", (c) => (raw += c));
  process.stdin.on("end", () => {
    try {
      const list = JSON.parse(raw);
      const hit = list.find((d) => d.name === process.env.DB_NAME);
      process.stdout.write(hit ? hit.uuid : "");
    } catch {}
  });
' DB_NAME="$DB_NAME")"

if [ -z "$DB_ID" ]; then
  echo "   creating"
  OUT="$($WRANGLER d1 create "$DB_NAME" 2>&1)"
  echo "$OUT"
  DB_ID="$(printf '%s' "$OUT" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1)"
else
  echo "   exists: $DB_ID"
fi
[ -n "$DB_ID" ] || { echo "no database id — stopping before deploy"; exit 1; }

# Point the config at the real database, keeping the rest of the file intact.
node -e '
  const fs = require("fs");
  const path = process.argv[1];
  const id = process.argv[2];
  let s = fs.readFileSync(path, "utf8");
  s = s.replace(/database_id = "[^"]*"/, `database_id = "${id}"`);
  s = s.replace(/AUTH_SECRET = "[^"]*"/, 'AUTH_SECRET = "set-as-a-worker-secret"');
  fs.writeFileSync(path, s);
' "$CONFIG" "$DB_ID"

echo "== 3/5 apply the schema to the real database"
$WRANGLER d1 migrations apply "$DB_NAME" --remote --config "$CONFIG"

echo "== 4/5 the session secret"
printf '%s' "$AUTH_SECRET" | $WRANGLER secret put AUTH_SECRET --config "$CONFIG"

echo "== 5/5 deploy"
$WRANGLER deploy --config "$CONFIG" 2>&1 | tee /tmp/deploy.log

echo
echo "== rendered digits"
# A source scan passes while a screen still prints Arabic-Indic; this reads the
# deployed text. Skipped only when no Playwright module is available, and said so.
if [ -n "${PLAYWRIGHT_MODULE:-}" ]; then
  PLAYWRIGHT_MODULE="$PLAYWRIGHT_MODULE" CHROME_PATH="${CHROME_PATH:-}" \
    node scripts/check-digits.mjs "https://studyflow-nextgen.studyflow-omar.workers.dev" || {
      echo "Arabic-Indic digits are in the rendered app — fix before this URL is shared" >&2
      exit 1
    }
else
  echo "   skipped: set PLAYWRIGHT_MODULE to run the rendered-text digits check"
fi

echo
echo "worker version:"
grep -oE 'Current Version ID: [0-9a-f-]+' /tmp/deploy.log || true
echo "url: https://studyflow-nextgen.studyflow-omar.workers.dev"
