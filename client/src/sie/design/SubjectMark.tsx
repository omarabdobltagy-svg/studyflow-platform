import React from "react";
import { subjectToken } from "./subjectTone";

/**
 * A subject, marked by its own letter in its own tone.
 *
 * Five tones of one brand orange are too close to tell apart at chip size, so
 * the mark carries the letter as well: ع for العربية, ت for التاريخ, ب for
 * البرمجة, and so on. The letter is what the student reads; the tone is what
 * the eye sorts by.
 */
export function SubjectMark({ name, size = 16 }: { name: string; size?: number }) {
  const short = (name || "?").trim().replace(/^ال/, "");
  const letter = Array.from(short)[0] ?? "?";
  const token = subjectToken(name);
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "0 0 auto",
        width: size,
        height: size,
        borderRadius: 999,
        /* The letter is read, not just sensed. White on the pale end of the
           subject scale measured 1.98:1, so the letter takes the near-black
           ink the accent already uses: 8:1 on the palest tone, 4.4:1 on the
           deepest. */
        background: token,
        color: "#0b0908",
        fontSize: size * 0.62,
        fontWeight: 700,
        lineHeight: 1,
      }}
    >
      {letter}
    </span>
  );
}
