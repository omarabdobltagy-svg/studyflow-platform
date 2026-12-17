/**
 * Proof for the provenance rule: every completed lesson, the kind it claims,
 * and the evidence behind it. Run with:
 *   npx esbuild scripts/verify-provenance.ts --bundle --format=esm --platform=neutral \
 *     --outfile=/tmp/verify-provenance.mjs && node /tmp/verify-provenance.mjs
 * Exits non-zero if any completion claims more than its evidence supports.
 */
import { createScenarioState } from "../core/scenarios";
import {
  applyGradedProgress,
  applyStatedProgress,
  completionClaim,
  computeBootstrapSnapshot,
  pruneUncapturedProgress,
} from "../core/engine";

const state = createScenarioState("normal");
applyGradedProgress(state);
applyStatedProgress(state);
pruneUncapturedProgress(state);
const snapshot = computeBootstrapSnapshot(state);

const rows: string[] = [];
let violations = 0;
for (const [lessonId, st] of Object.entries(state.lessonStates)) {
  const claim = completionClaim(st);
  if (claim === "none" && !st.confirmedCompletion) continue;
  const evidence = st.progressEvidence ?? "";
  if (claim === "none" && st.confirmedCompletion) {
    rows.push(`${lessonId} CLAIMS NOTHING (no kind or no evidence)`);
    violations += 1;
    continue;
  }
  if (claim !== "none" && !evidence) {
    rows.push(`${lessonId} ${claim} WITHOUT EVIDENCE`);
    violations += 1;
    continue;
  }
  rows.push(`${lessonId} ${claim} — ${evidence.slice(0, 60)}`);
}

console.log("=== completed lessons and what they claim ===");
for (const row of rows) console.log(row);
console.log("\n=== per subject ===");
for (const s of snapshot.roadmap.subjects) {
  console.log(`${s.subjectName}: ${s.completedCount}/${s.totalCount} done, ${s.statedCount ?? 0} stated`);
}
console.log(`\nviolations: ${violations}`);
process.exit(violations === 0 ? 0 : 1);

// Diagnostics: what the Programming roadmap actually holds.
const prog = snapshot.roadmap.subjects.find((s) => s.subjectId === "PROG_AI_G2_BAC");
if (prog) {
  console.log("\n=== programming roadmap items ===");
  for (const unit of prog.units) {
    for (const l of unit.lessons) console.log(`${l.id} claim=${l.claim} completed=${l.completed} unit=${unit.title.slice(0, 24)}`);
  }
}
