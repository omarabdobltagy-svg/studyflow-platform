#!/usr/bin/env bash
set -euo pipefail

# Reconstruct the application tree used by the Dockerfile.
mkdir -p .vercel-source
tar -xf studyflow-source.tar -C .vercel-source
cp -a .vercel-source/. .
cp -a overrides/. .

# Use the lockfile-compatible pnpm binary directly. Vercel's base image may
# put an older global pnpm earlier in PATH than Corepack's shim.
npx --yes --package=pnpm@10.4.1 pnpm --version
npx --yes --package=pnpm@10.4.1 pnpm install --no-frozen-lockfile
