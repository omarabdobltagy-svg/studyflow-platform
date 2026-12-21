import React from "react";
import { arDigits } from "../../copy/ar";
import styles from "./ChatScreen.module.css";

/**
 * The model's answer, read as the student would read it.
 *
 * A chat that prints raw markdown at a student is a chat that looks like a
 * terminal. This renders the small set of things a study answer actually uses —
 * paragraphs, a short list, a bolded number, a quoted line — and nothing else,
 * because anything richer would be the model deciding the layout.
 */

type Inline = { text: string; bold?: boolean; code?: boolean; italic?: boolean };

function inlineSegments(line: string): Inline[] {
  const segments: Inline[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(line))) {
    if (match.index > last) segments.push({ text: line.slice(last, match.index) });
    const token = match[0];
    if (token.startsWith("**")) segments.push({ text: token.slice(2, -2), bold: true });
    else if (token.startsWith("`")) segments.push({ text: token.slice(1, -1), code: true });
    else segments.push({ text: token.slice(1, -1), italic: true });
    last = match.index + token.length;
  }
  if (last < line.length) segments.push({ text: line.slice(last) });
  return segments;
}

/** A Latin run inside an Arabic line — a revision id, an address, a storage
    key, or a whole English sentence — is reordered by the bidi algorithm unless
    it is isolated. The run is a *sentence*, not a word: isolating every word
    separately laid an English sentence out right-to-left, word by word, so it
    read backwards. Spaces inside the run belong to it. */
const LATIN_RUN = /[A-Za-z][A-Za-z0-9_.@:#/'’-]*(?:[ \t]+[A-Za-z0-9][A-Za-z0-9_.@:#/'’-]*)*/g;

function isolateLatin(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  LATIN_RUN.lastIndex = 0;
  while ((match = LATIN_RUN.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index));
    out.push(<bdi key={`bdi-${match.index}`}>{match[0]}</bdi>);
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function renderLine(line: string, key: number): React.ReactNode {
  return (
    <React.Fragment key={key}>
      {inlineSegments(line).map((segment, index) =>
        segment.bold ? (
          <strong key={index}>{isolateLatin(segment.text)}</strong>
        ) : segment.code ? (
          <code key={index} className={styles.code}>
            {isolateLatin(segment.text)}
          </code>
        ) : segment.italic ? (
          <em key={index}>{isolateLatin(segment.text)}</em>
        ) : (
          <React.Fragment key={index}>{isolateLatin(segment.text)}</React.Fragment>
        ),
      )}
    </React.Fragment>
  );
}

/** Arabic-Indic digits everywhere except inside a Latin token. A revision id,
    an address or a storage key is an identifier: converting its digits prints a
    string that no longer matches the thing it names. */
function digitsForReading(text: string): string {
  return text
    .split(/([A-Za-z][A-Za-z0-9_.@:#/'’-]*(?:[ \t]+[A-Za-z0-9][A-Za-z0-9_.@:#/'’-]*)*)/g)
    .map((part) => (/^[A-Za-z]/.test(part) ? part : arDigits(part)))
    .join("");
}

export function MessageBody({ text }: { text: string }) {
  /* The model is asked for Arabic-Indic digits; this is the net under it. It
     runs on the rendered copy only, never on the stored text: the plan block is
     parsed from the raw message, where a converted date would stop being a date. */
  const blocks = digitsForReading(text).split(/\n{2,}/);
  return (
    <div className={styles.body}>
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n").filter((line) => line.trim().length > 0);
        if (!lines.length) return null;

        const isList = lines.every((line) => /^\s*([-•*]|\d+\.)\s+/.test(line));
        if (isList) {
          const ordered = /^\s*\d+\./.test(lines[0]);
          const items = lines.map((line, index) => (
            <li key={index}>{renderLine(line.replace(/^\s*([-•*]|\d+\.)\s+/, ""), index)}</li>
          ));
          return ordered ? <ol key={blockIndex}>{items}</ol> : <ul key={blockIndex}>{items}</ul>;
        }

        if (lines.length === 1 && /^#{1,3}\s/.test(lines[0])) {
          return (
            <p key={blockIndex} className={styles.heading}>
              {renderLine(lines[0].replace(/^#{1,3}\s/, ""), 0)}
            </p>
          );
        }

        if (lines.every((line) => line.startsWith(">"))) {
          return (
            <blockquote key={blockIndex}>
              {lines.map((line, index) => (
                <p key={index}>{renderLine(line.replace(/^>\s?/, ""), index)}</p>
              ))}
            </blockquote>
          );
        }

        return (
          <p key={blockIndex}>
            {lines.map((line, index) => (
              <React.Fragment key={index}>
                {index > 0 ? <br /> : null}
                {renderLine(line, index)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
