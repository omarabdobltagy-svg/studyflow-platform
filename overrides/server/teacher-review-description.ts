import {
  getSIECheckpointBranches,
  getSIECheckpointProgressBranches,
  normalizeSIECheckpointFrontier,
} from "@shared/sie-catalog";

export type TeacherReviewDescriptionMatchInput = {
  subjectId: string;
  branchId: string;
  title?: string | null;
  description?: string | null;
};

export type ExactTeacherReviewTopicMatch = {
  subjectId: string;
  branchId: string;
  branchTitle: string;
  nodeId: string;
  /** Progress/exam-scope id for grouped curriculum topics. */
  scopeNodeId: string;
  title: string;
  matchedAlias?: string;
};

export type ExactTeacherReviewTopicOptions = {
  branchId?: string;
  allowedNodeIds?: Iterable<string>;
};

// A short, human-used name is only accepted when the curriculum explicitly
// defines it as an alias of one canonical checkpoint. Never infer aliases with
// token overlap or semantic similarity.
const REVIEW_TOPIC_ALIASES: Record<string, string[]> = {
  ARB_U2_N1: ["الممنوع من الصرف"],
};

const NEUTRAL_TOPIC_PREFIXES = new Set([
  "مراجعه", "شرح", "درس", "موضوع",
]);

const NON_EXACT_EXTENSION_WORDS = new Set([
  "تابع", "استكمال", "تطبيق", "تطبيقات", "تدريب", "تدريبات",
  "تمرين", "تمارين", "حل", "حلول", "اسئله", "سوال", "اسئله",
]);

function normalizeDescriptionText(value: string): string {
  return value.normalize("NFKC")
    .toLocaleLowerCase("ar")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeExactTopicLabel(value: string): string {
  const tokens = normalizeDescriptionText(value).split(" ").filter(Boolean);
  // Strip only neutral descriptors. Words such as "تابع" and "تطبيقات" remain,
  // so a follow-up lesson cannot be silently collapsed into its parent lesson.
  while (tokens.length > 1 && NEUTRAL_TOPIC_PREFIXES.has(tokens[0])) tokens.shift();
  return tokens.join(" ");
}

function isBlockedDescriptionContext(before: string, after: string): boolean {
  const beforeWords = before.split(" ").filter(Boolean).slice(-3);
  const afterWords = after.split(" ").filter(Boolean).slice(0, 2);
  return beforeWords.some(word => NON_EXACT_EXTENSION_WORDS.has(word))
    || afterWords.some(word => NON_EXACT_EXTENSION_WORDS.has(word));
}

/**
 * Match one analyzed video topic to one exact curriculum checkpoint.
 *
 * The topic title must equal the canonical lesson title or a manually curated
 * alias. No fuzzy token-overlap fallback is permitted. Optional branch and
 * node allow-lists let exam-scope validation restrict matching further.
 */
export function matchExactTeacherReviewTopic(
  subjectIds: string[],
  topicTitle: string,
  options: ExactTeacherReviewTopicOptions = {},
): ExactTeacherReviewTopicMatch | null {
  const normalizedTopic = normalizeExactTopicLabel(topicTitle);
  if (!normalizedTopic) return null;
  const allowedNodeIds = options.allowedNodeIds ? new Set(options.allowedNodeIds) : null;
  const matches: ExactTeacherReviewTopicMatch[] = [];

  for (const subjectId of subjectIds) {
    // Match the raw curriculum checkpoints, not the student progress picker:
    // that picker intentionally collapses a lesson, its continuation and its
    // application into one progress topic.
    for (const branch of getSIECheckpointBranches(subjectId)) {
      if (options.branchId && branch.branchId !== options.branchId) continue;
      for (const choice of branch.choices) {
        // A checkpoint with a parent is a continuation/application, not a
        // standalone lesson recommendation. Do not let it masquerade as its
        // parent topic.
        if (choice.parentNodeId) continue;
        const scopeNodeId = normalizeSIECheckpointFrontier(subjectId, branch.branchId, choice.nodeId);
        if (allowedNodeIds && !allowedNodeIds.has(choice.nodeId) && !allowedNodeIds.has(scopeNodeId)) continue;
        const canonical = normalizeDescriptionText(choice.title);
        const aliases = (REVIEW_TOPIC_ALIASES[choice.nodeId] ?? []).map(normalizeDescriptionText);
        if (normalizedTopic === canonical) {
          matches.push({
            subjectId,
            branchId: branch.branchId,
            branchTitle: branch.branchTitle,
            nodeId: choice.nodeId,
            scopeNodeId,
            title: choice.title,
          });
          continue;
        }
        const matchedAlias = aliases.find(alias => normalizedTopic === alias);
        if (matchedAlias) {
          matches.push({
            subjectId,
            branchId: branch.branchId,
            branchTitle: branch.branchTitle,
            nodeId: choice.nodeId,
            scopeNodeId,
            title: choice.title,
            matchedAlias,
          });
        }
      }
    }
  }

  const uniqueMatches = [...new Map(matches.map(match => [match.nodeId, match])).values()];
  return uniqueMatches.length === 1 ? uniqueMatches[0] : null;
}

/**
 * Prefer the publisher-supplied YouTube description when it explicitly names a
 * curriculum checkpoint in the exact requested branch. A generic "revision"
 * title is never evidence. Fuzzy catalog matching is intentionally disabled.
 */
export function matchTeacherReviewDescription(input: TeacherReviewDescriptionMatchInput): string[] {
  const rawDescription = String(input.description ?? "").trim();
  if (rawDescription.length < 60) return [];

  const branch = getSIECheckpointProgressBranches(input.subjectId)
    .find(item => item.branchId === input.branchId);
  if (!branch?.choices?.length) return [];

  const normalizedDescription = normalizeDescriptionText(rawDescription);
  const paddedDescription = " " + normalizedDescription + " ";
  const matchedTitles: string[] = [];

  for (const choice of branch.choices) {
    const candidateTerms = [
      choice.title,
      ...(REVIEW_TOPIC_ALIASES[choice.nodeId] ?? []),
    ].map(normalizeDescriptionText).filter(Boolean);

    let isExplicitlyNamed = false;
    for (const candidate of candidateTerms) {
      const needle = " " + candidate + " ";
      let index = paddedDescription.indexOf(needle);
      while (index >= 0) {
        const before = paddedDescription.slice(0, index).trim();
        const after = paddedDescription.slice(index + needle.length).trim();
        if (!isBlockedDescriptionContext(before, after)) {
          isExplicitlyNamed = true;
          break;
        }
        index = paddedDescription.indexOf(needle, index + 1);
      }
      if (isExplicitlyNamed) break;
    }

    if (isExplicitlyNamed) matchedTitles.push(choice.title);
    if (matchedTitles.length >= 5) break;
  }

  return [...new Set(matchedTitles)];
}
