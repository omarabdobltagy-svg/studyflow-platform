/**
 * One numbering system for the whole app: Arabic-Indic digits (٠-٩) in every
 * number, percentage, duration and date. Screens never format numbers themselves.
 */
const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/g;

function toLatinDigit(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  return ch;
}

/** Any string or number, with every digit printed Arabic-Indic. */
export function num(input: string | number): string {
  return String(input)
    .replace(ARABIC_INDIC, toLatinDigit)
    .replace(/[0-9]/g, (digit) => String.fromCharCode(0x0660 + Number(digit)));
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

/**
 * A length of time in words, the way a person says it: «9 ساعات و9 دقايق», not
 * «9:09:00», which reads as a clock time. Minutes in, Arabic out.
 */
export function durationAr(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 1) return "أقل من دقيقة";
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const hoursWord = hours === 1 ? "ساعة" : hours === 2 ? "ساعتين" : hours >= 3 && hours <= 10 ? "ساعات" : "ساعة";
  const minutesWord = rest === 1 ? "دقيقة" : rest === 2 ? "دقيقتين" : rest >= 3 && rest <= 10 ? "دقايق" : "دقيقة";
  /* One and two carry their own word: «ساعتين», never «2 ساعتين». */
  const hoursText = hours === 1 ? "ساعة" : hours === 2 ? "ساعتين" : `${num(hours)} ${hoursWord}`;
  const minutesText = rest === 1 ? "دقيقة" : rest === 2 ? "دقيقتين" : `${num(rest)} ${minutesWord}`;
  if (hours === 0) return minutesText;
  if (rest === 0) return hoursText;
  return `${hoursText} و${minutesText}`;
}


/** A count of lessons, with the same 3–10 plural rule as the rest of the copy. */
export function lessonsAr(count: number): string {
  const n = Math.abs(Math.round(count));
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسين";
  if (n >= 3 && n <= 10) return `${num(n)} دروس`;
  return `${num(n)} درس`;
}

/** A count of tasks in the words Arabic actually uses for that number. */
export function tasksAr(count: number): string {
  const n = Math.abs(Math.round(count));
  if (n === 1) return "مهمة واحدة";
  if (n === 2) return "مهمتين";
  if (n >= 3 && n <= 10) return `${num(n)} مهام`;
  return `${num(n)} مهمة`;
}
