/**
 * One subject, two tones.
 *
 * `subjectToken` is the data colour: the dot in a calendar cell, the mark on a
 * row. It is allowed to be vivid, because it is the only thing carrying the
 * subject there.
 *
 * `subjectTint` is the same colour pulled towards the page: it paints the art
 * inside a card, which has to sit at the contrast of a printed photograph and
 * never read as the live accent. Amber is deliberately absent from the palette:
 * it means a warning about money or loss now.
 */
const SUBJECT_TOKENS = [
  /* Five tones of the one brand orange, not five unrelated hues: the same hue
     darkened, lightened, muted and pulled towards the page, so a subject is
     still told apart at chip size without leaving the palette. */
  "var(--signal)",
  "color-mix(in srgb, var(--signal) 58%, #2A1108)",
  "color-mix(in srgb, var(--signal) 52%, #FFFFFF)",
  "color-mix(in srgb, var(--signal) 74%, #2A1108)",
  "color-mix(in srgb, var(--signal) 42%, var(--text-muted))",
] as const;

import { findSubject } from "../copy/subjects";

/**
 * Which tone a subject owns. The four subjects carry their index in the
 * subject table: hashing the name gave «اللغة العربية» and «التاريخ» the same
 * tone, so two subjects shared a colour. A name outside the four still hashes.
 */
function toneIndex(subject: string): number {
  const known = findSubject(subject);
  if (known) return known.tone;
  return hashOf(subject) % SUBJECT_TOKENS.length;
}

function hashOf(subject: string): number {
  let hash = 0;
  for (let i = 0; i < subject.length; i += 1) hash = (hash * 31 + subject.charCodeAt(i)) % 9973;
  return hash;
}

export function subjectToken(subject: string): string {
  return SUBJECT_TOKENS[toneIndex(subject)];
}

/**
 * The letter on the mark, chosen by the tone it sits on.
 *
 * Measured against the composited tone, the better of the two inks:
 * Signal 5.4:1, deep mix 7.3:1, pale mix 10.1:1, brown mix 5.6:1, muted mix
 * 6.0:1. Every tone clears 4.5:1; the pale one only with the near-black ink.
 */
const SUBJECT_INKS = ["#0b0908", "#fff", "#0b0908", "#fff", "#fff"] as const;

export function subjectInk(subject: string): string {
  return SUBJECT_INKS[toneIndex(subject)];
}

export function subjectTint(subject: string): string {
  return `color-mix(in srgb, ${subjectToken(subject)} 52%, var(--text-muted))`;
}

export function subjectSeed(id: string): number {
  return hashOf(id);
}
