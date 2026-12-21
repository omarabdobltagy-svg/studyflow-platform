import React from "react";

/** A Latin run inside an Arabic line — a revision id, an address, a storage
    key, or a whole English sentence — is reordered by the bidi algorithm unless
    it is isolated. The run is a *sentence*, not a word: isolating every word
    separately laid an English sentence out right-to-left, word by word, so it
    read backwards. Spaces inside the run belong to it. */
const LATIN_RUN = /[A-Za-z][A-Za-z0-9_.@:#/'’-]*(?:[ \t]+[A-Za-z0-9][A-Za-z0-9_.@:#/'’-]*)*/g;

/**
 * كل مقطع لاتيني جوه سطر عربي بيتلفّ في `<bdi dir="ltr">`: من غيره خوارزمية
 * الاتجاه بتعيد ترتيب كلماته، فالسطر بيتقري مرتين وبترتيب غلط.
 */
export function isolateLatin(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  LATIN_RUN.lastIndex = 0;
  while ((match = LATIN_RUN.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index));
    /* المقطع الطويل بياخد سطره: لواقع في نص جملة عربية، بيسرق نص السطر
       فالجملة بتتقطع لنصين والعين بتقرا اللي على الشمال الأول — الترتيب
       سليم في الخوارزمية والقراية بتتوه. فوق ١٥ حرف = كتلة مستقلة. */
    const block = match[0].trim().length > 15;
    out.push(
      <bdi key={`bdi-${match.index}`} dir="ltr" data-block={block ? "true" : undefined}>
        {match[0]}
      </bdi>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
