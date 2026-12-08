# StudyFlow Next-Gen — Antigravity Operations Manual (Sections 19.1–19.5)

This document is the authoritative operations and runtime guide for StudyFlow Next-Gen running on **Antigravity Remote**. Railway deployments are permanently discontinued (see Section 19.5 and [`RAILWAY-DEPLOYMENT.md`](./RAILWAY-DEPLOYMENT.md)).

---

## 19.1 Antigravity Remote Runtime Architecture

StudyFlow uses an overlay build model defined in [`Dockerfile`](./Dockerfile) and [`.github/workflows/studyflow-validation.yml`](./.github/workflows/studyflow-validation.yml):

- **Source Repository (Source of Truth):** `/home/antigravity/omarabdobltagy-svg/studyflow-platform`
  - Base snapshot: `studyflow-source.tar`
  - Maintained edits & new files: `overrides/` (plus root config/docs such as `.env.example`, `API_KEYS_SETUP.md`, `CREDENTIALS_STATUS.md`, `ANTIGRAVITY_OPERATIONS.md`, and `scripts/visual-qa.cjs`)
  - **Rule:** Never make permanent edits only in `/home/antigravity/studyflow-work`; always author code changes inside `overrides/` and sync them into the assembled work tree.
- **Assembled Work Tree:** `/home/antigravity/studyflow-work` (constructed by extracting `studyflow-source.tar` and overlaying `overrides/.` on top).
- **Runtime Toolchain:**
  - Node.js `v22` (`node`)
  - Corepack + `pnpm@10.4.1` (pinned in `overrides/package.json`)
  - TypeScript `5.9.3`, Vite `7`, esbuild `0.25`, Vitest `2`
  - Docker `mysql:8.0`
- **Process & Endpoints:**
  - Default port: `3000` (configurable via `PORT`, e.g. `4173` for Playwright visual QA)
  - Dev server: `pnpm dev` (`NODE_ENV=development tsx watch server/_core/index.ts`)
  - Production server: `pnpm build && pnpm start` (`NODE_ENV=production node dist/index.js`)
  - Health / Cairo time check: `GET /api/system/time`
- **Session & Vite Cleanliness:**
  - Local auth uses `getLocalSessionSecret()` (`overrides/server/_core/env.ts`) shared consistently by `context.ts` (tRPC/SSE) and `sdk.ts` (`storageProxy` attachment downloads), eliminating the legacy `APP_SESSION_SECRET` vs. `JWT_SECRET` split.
  - `overrides/vite.config.ts` gates `vitePluginManusRuntime` so local Antigravity builds do not inject deprecated `unload` listeners.

---

## 19.2 Local MySQL 8 Container Setup (`studyflow-mysql`)

StudyFlow uses a local Docker MySQL 8.0 container named `studyflow-mysql` on `127.0.0.1:3306` with two separate logical databases:

1. **`studyflow_dev`** — Interactive local application development database.
2. **`studyflow_test`** — Isolated Vitest DB integration database (**note:** `server/assistant-conversations.db.test.ts` requires `NODE_ENV=test` AND a database name ending with `_test`).

### Start or Provision `studyflow-mysql`

> [!NOTE]
> Pass `--health-cmd` and Docker container flags **before** the `mysql:8.0` image argument; flags placed after `mysql:8.0` are passed to `mysqld` and will fail startup.

```bash
docker run -d --name studyflow-mysql \
  -e MYSQL_ROOT_PASSWORD=test-password \
  -e MYSQL_DATABASE=studyflow_test \
  -p 3306:3306 \
  --health-cmd="mysqladmin ping -h 127.0.0.1 -uroot -ptest-password" \
  --health-interval=5s --health-timeout=5s --health-retries=15 \
  mysql:8.0
```

If the container already exists and is stopped:

```bash
docker start studyflow-mysql
```

Create `studyflow_dev` alongside `studyflow_test` if it does not yet exist:

```bash
docker exec studyflow-mysql mysql -h 127.0.0.1 -uroot -ptest-password \
  -e "CREATE DATABASE IF NOT EXISTS \`studyflow_dev\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE DATABASE IF NOT EXISTS \`studyflow_test\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

Connection strings for local commands:

```bash
# Development database
export DATABASE_URL="mysql://root:test-password@127.0.0.1:3306/studyflow_dev"

# Test database (Vitest DB integration tests)
export DATABASE_URL="mysql://root:test-password@127.0.0.1:3306/studyflow_test"
```

*(Never commit real passwords; for remote or shared deployments, change the password and store `DATABASE_URL` in Antigravity `Settings > Environment`.)*

---

## 19.3 Persistence Classification: `TEMPORARY DEVELOPMENT ONLY`

> [!WARNING]
> **Persistence Classification: `TEMPORARY DEVELOPMENT ONLY`**
>
> - The local MySQL 8 container (`studyflow-mysql`) and any local dev attachment files reside **inside the session-level Antigravity VM container storage**.
> - This storage is **NOT permanent production persistence**. Resetting the VM, recreating the container, pruning Docker volumes (`docker rm -v`), or wiping workspace storage will permanently destroy local database tables and uploaded files.
> - **For durable student data or production hosting:** Provision an external managed MySQL 8 instance (`DATABASE_URL`) and S3-compatible cloud bucket (`STUDYFLOW_STORAGE_*`), and configure them via Antigravity **`Settings > Environment`**.

---

## 19.4 Build, Sync & Migration Workflow (`sync-and-verify.sh` & `scripts/migrate-local-auth.mjs`)

### Work-Tree Sync & Verification (`sync-and-verify.sh`)

When iterating on StudyFlow inside Antigravity, apply changes in `overrides/`, sync into `/home/antigravity/studyflow-work`, and verify:

```bash
# Fast incremental sync + typecheck + Vitest + production build
sync-and-verify.sh

# Include idempotent additive SQL migrations
sync-and-verify.sh --migrate

# Full clean DB reset (studyflow_test) + drizzle push + additive migrations
sync-and-verify.sh --reset-db

# Full clean rebuild from studyflow-source.tar + overrides/ + pnpm install
sync-and-verify.sh --full --migrate

# Also run headless Chromium responsive visual QA against built server
sync-and-verify.sh --visual-qa
```

Manual equivalent (for reference):

```bash
REPO=/home/antigravity/omarabdobltagy-svg/studyflow-platform
WORK=/home/antigravity/studyflow-work

cp -a "$REPO/scripts/." "$WORK/scripts/"
cp -a "$REPO/overrides/." "$WORK/"

cd "$WORK"
export DATABASE_URL="mysql://root:test-password@127.0.0.1:3306/studyflow_test"
export APP_SESSION_SECRET="local-dev-session-secret-not-for-production"
export JWT_SECRET="ci-only-test-secret-not-for-production"

pnpm check
NODE_ENV=test pnpm test
pnpm build
```

### Idempotent Additive Migrations (`scripts/migrate-local-auth.mjs`)

- `overrides/drizzle/schema.ts` defines the authoritative Drizzle schema (24 baseline tables plus StudyFlow Next-Gen additions including `studentProfiles.selectionJson` `MEDIUMTEXT` upgrade and 7 Next-Gen tables: `lessonProgressRecords`, `aiApprovalProposals`, `aiWorkflowRuns`, `imageWorkspaceAssets`, `imageGenerationJobs`, `integrationConnections`, `guardianShareSettings`).
- `scripts/migrate-local-auth.mjs` applies safe, idempotent DDL checks (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN` only when absent, `MEDIUMTEXT` upgrade only if currently `TEXT`, foreign key & index validation, and marker tracking in `studyflow_migrations`).
- Run it safely on every environment update:

```bash
DATABASE_URL="mysql://root:test-password@127.0.0.1:3306/studyflow_dev" node scripts/migrate-local-auth.mjs
```

- **Gotcha:** On a brand-new empty database (`studyflow_dev`), run `pnpm db:push` once before `node scripts/migrate-local-auth.mjs` (because `migrate-local-auth.mjs` verifies the base `users` table exists before adding incremental tables). On an already-pushed database after re-syncing `overrides/`, use `node scripts/migrate-local-auth.mjs` (not repeated `pnpm db:push`) unless performing a clean `--reset-db`.

### Credential Readiness & Secret Hygiene

- Configure all optional/production secrets via Antigravity **`Settings > Environment`** (never in chat or committed files).
- See [`API_KEYS_SETUP.md`](./API_KEYS_SETUP.md) for the full credential guide and [`CREDENTIALS_STATUS.md`](./CREDENTIALS_STATUS.md) for current readiness.

---

## 19.5 Permanent Retirement of Railway

- **Railway is PERMANENTLY DISCONTINUED for StudyFlow.**
  - Former Railway Preview and Production services (`studyflow-preview-360-production.up.railway.app`, Railway pre-deploy hooks, and `RAILWAY_PUBLIC_DOMAIN`) are retired and must not be used for new deployments or secrets.
  - Use `STUDYFLOW_PUBLIC_URL` instead of `RAILWAY_PUBLIC_DOMAIN` if configuring a public HTTPS webhook origin.
  - [`RAILWAY-DEPLOYMENT.md`](./RAILWAY-DEPLOYMENT.md) is preserved strictly as a historical archive with a deprecation notice at the top.

---

## 19.6 Development Seeding & Runtime Helper (`TEMPORARY DEVELOPMENT ONLY`)

For interactive Antigravity Remote preview and browser QA against `studyflow_dev`:

```bash
cd /home/antigravity/studyflow-work
export DATABASE_URL="mysql://root:test-password@127.0.0.1:3306/studyflow_dev"

# Run additive migrations + seed realistic Baccalaureate student + print DB status
node scripts/dev-runtime.mjs

# Or run individual steps:
node scripts/seed-dev-student.mjs
node scripts/dev-runtime.mjs --check
```

- **Local Development Demo Account (`TEMPORARY DEVELOPMENT ONLY` — never use in production):**
  - Username: `omar.student`
  - Phone (`E.164`): `+201012345678` (or local `01012345678`)
  - Password: `StudyFlow2026!`
  - Seeded subjects: `ARB_G2_BAC`, `ENG1_G2_BAC`, `HIS_G2_BAC`, `PROG_AI_G2_BAC` (track `BAC_ENG_CS`), plus 7-state `lessonProgressRecords`, today's `tasks`, a pending `aiApprovalProposals` card, a pinned SQ3R note, `guardianShareSettings`, and an active revocable `.ics` calendar feed.

