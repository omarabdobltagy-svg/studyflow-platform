import React from "react";
import { subjectInk, subjectToken } from "./subjectTone";
import { subjectLetter } from "../copy/subjects";

/**
 * A subject, marked by its own letter in its own tone.
 *
 * Four tones of one brand orange are too close to tell apart at chip size, so
 * the mark carries the letter as well: ع for عربي, إ for إنجليزي, ت for تاريخ,
 * ب for برمجة. The letter is what the student reads; the tone is what the eye
 * sorts by.
 */
export function SubjectMark({ name, size = 16 }: { name: string; size?: number }) {
  /* The letter comes from the subject table, not from the name's first
     letter: «اللغة العربية» and «اللغة الإنجليزية» both began with «ال». */
  const letter = subjectLetter(name);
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
        /* The letter is read, not just sensed: white on the pale tone was
           1.98:1. Each tone gets the ink that clears 4.5:1 on it. */
        background: token,
        color: subjectInk(name),
        fontSize: size * 0.62,
        fontWeight: 700,
        lineHeight: 1,
      }}
    >
      {letter}
    </span>
  );
}
