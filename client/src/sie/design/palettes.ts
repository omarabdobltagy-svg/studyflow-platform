/**
 * The palettes the student can pick from.
 *
 * Adding a fourth one is a token file in ./palettes plus one entry here: the
 * token blocks are scoped by data-palette, so nothing else has to change.
 * Order is the order the picker shows.
 */
export type SiePalette = "paper" | "instrument" | "editorial";

export const PALETTES: readonly { id: SiePalette; labelKey: string }[] = [
  { id: "paper", labelKey: "paper" },
  { id: "instrument", labelKey: "instrument" },
  { id: "editorial", labelKey: "editorial" },
] as const;

export const DEFAULT_PALETTE: SiePalette = "instrument";

export function isSiePalette(value: unknown): value is SiePalette {
  return value === "paper" || value === "instrument" || value === "editorial";
}
