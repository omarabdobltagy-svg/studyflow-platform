#!/usr/bin/env bash
set -euo pipefail

# Reconstruct the application tree used by the Dockerfile.
mkdir -p .vercel-source
tar -xf studyflow-source.tar -C .vercel-source
cp -a .vercel-source/. .
cp -a overrides/. .

# Vercel's image includes an older global pnpm; replace it with the
# exact package-manager major/minor version declared by this project.
npm install --global pnpm@10.4.1
test "$(pnpm --version)" = "10.4.1"
pnpm install --no-frozen-lockfile
