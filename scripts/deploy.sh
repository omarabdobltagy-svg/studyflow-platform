#!/usr/bin/env bash
# Deploy the current branch head to Cloudflare, and fail loudly instead of
# shipping a stale bundle. A build that did not run is a deploy that did not
# happen, so every step here is fatal: set -e plus an explicit check, because
# a silent failure here already put an old bundle in front of a person once.
set -euo pipefail

cd "$(dirname "$0")/.."

DOMAIN="https://studyflow-nextgen.studyflow-omar.workers.dev"
BRANCH="feature/integration"
WORK="${WORK:-/dev/shm/mehwar-deps}"
TOKEN_FILE="/home/sandbox/.vault/cloudflare-api-token-studyflow-omar-cf5148/password"
ACCOUNT_ID="1c99afd0913dbcc55224314e713ae19a"

say() { printf '%s\n' "$*"; }
die() { printf '\nDEPLOY FAILED: %s\n' "$*" >&2; exit 1; }

# 1. Toolchain. Nothing downstream runs on a missing or half-built install.
mkdir -p "$WORK"
if [ ! -x "$WORK/node_modules/.bin/vite" ]; then
  say "deps missing in $WORK — installing"
  tar --exclude=.git --exclude=node_modules -cf - . | (cd "$WORK" && tar xf -) || die "could not stage the repo in $WORK"
  ( cd "$WORK" && pnpm install --frozen-lockfile --ignore-scripts --node-linker=hoisted ) || die "pnpm install failed"
fi
[ -x "$WORK/node_modules/.bin/vite" ] || die "vite missing after install"
ESB="$WORK/node_modules/@esbuild/linux-x64/bin/esbuild"
[ -x "$ESB" ] || die "esbuild missing after install"
rm -rf node_modules
ln -s "$WORK/node_modules" node_modules
[ -x node_modules/.bin/vite ] || die "node_modules link is not usable"

# 2. Client build. Its exit code decides whether anything gets deployed.
say "building client"
if ! "$WORK/node_modules/.bin/vite" build; then
  die "vite build failed — nothing deployed"
fi
[ -f dist/public/index.html ] || die "vite build left no dist/public/index.html"

# 3. Stamp the build, then bundle the worker with the same commit.
node scripts/stamp-build.mjs || die "stamp-build failed"
COMMIT=$(git rev-parse HEAD)
say "commit $COMMIT"
"$ESB" edge-worker/sie-worker.ts --bundle --format=esm --platform=neutral --target=es2022 \
  --log-level=error --outfile=edge-worker/worker.mjs || die "worker bundle failed"
grep -q "$COMMIT" edge-worker/worker.mjs || die "worker bundle does not carry $COMMIT"
grep -q "$COMMIT" dist/public/build.json || die "dist build.json does not carry $COMMIT"
[ -f dist/public/sw.js ] && grep -q "$COMMIT" dist/public/sw.js || say "note: no stamped sw.js in dist"

# 4. Deploy.
[ -r "$TOKEN_FILE" ] || die "cloudflare token not readable at $TOKEN_FILE"
export CLOUDFLARE_API_TOKEN="$(cat "$TOKEN_FILE")"
export CLOUDFLARE_ACCOUNT_ID="$ACCOUNT_ID"
export CI=true
say "deploying"
npx --yes wrangler@4 deploy -c wrangler.toml || die "wrangler deploy failed"

# 5. Prove the live worker is this commit, not a cached or older one.
LIVE=""
for _ in 1 2 3 4 5 6 7 8 9 10; do
  sleep 4
  LIVE=$(curl -fsS "$DOMAIN/build.json" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).commit||"")}catch{console.log("")}})') || LIVE=""
  [ "$LIVE" = "$COMMIT" ] && break
done
[ "$LIVE" = "$COMMIT" ] || die "live build.json says '${LIVE:-nothing}', expected $COMMIT — the deploy did not take"

# 6. Push, so the branch and the live site never disagree.
GIT_ASKPASS="${GIT_ASKPASS:-/tmp/ap.sh}" GIT_TERMINAL_PROMPT=0 git push origin "HEAD:$BRANCH" || die "push failed"

say "OK: $COMMIT is live on $DOMAIN"
