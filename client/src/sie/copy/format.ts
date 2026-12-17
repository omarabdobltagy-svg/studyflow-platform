/**
 * One numbering system for the whole app: Latin digits (0-9) in every number,
 * percentage, duration and date. Screens never format numbers themselves.
 */
const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/g;

function toLatinDigit(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  return ch;
}

/** Any string or number, with every Arabic-Indic digit turned into a Latin one. */
export function num(input: string | number): string {
  return String(input).replace(ARABIC_INDIC, toLatinDigit);
}

/** «52%» stays one token: it can never break across lines. */
export function pct(value: number): string {
  return `${num(Math.round(value))}%`;
}

/** One duration format for the whole app: 13:44, or 1:02:30 past the hour. */
export function clock(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(secs)}` : `${minutes}:${two(secs)}`;
}

/** Clock time in Cairo, 24 hours: «07:40». */
export function clockTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${num(get("hour").padStart(2, "0"))}:${num(get("minute").padStart(2, "0"))}`;
}
