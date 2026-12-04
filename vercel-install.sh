#!/usr/bin/env bash
set -euo pipefail

# Reconstruct the same application tree used by the Dockerfile: extract the
# source archive, then overlay maintained files from overrides/.
mkdir -p .vercel-source
tar -xf studyflow-source.tar -C .vercel-source
cp -a .vercel-source/. .
cp -a overrides/. .
corepack enable
pnpm install --frozen-lockfile
