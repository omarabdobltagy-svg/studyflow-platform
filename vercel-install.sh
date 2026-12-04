#!/usr/bin/env bash
set -euo pipefail

# Reconstruct the same application tree used by the Dockerfile: extract the
# source archive, then overlay maintained files from overrides/.
mkdir -p .vercel-source
tar -xf studyflow-source.tar -C .vercel-source
cp -a .vercel-source/. .
cp -a overrides/. .

# Pin the package manager to the exact version declared by the project.
corepack enable
corepack prepare pnpm@10.4.1 --activate
pnpm --version
pnpm install --no-frozen-lockfile
