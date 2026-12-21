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
  /* Floor, never round: 99 of 100 is 99%, not «100%» on work that is not done. */
  return `${num(Math.floor(value))}%`;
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
 * A length of time in words, the way a person says it.
 *
 * Under an hour it is minutes, exactly as the platform gave them: «٣٣ دقيقة».
 * An hour or more is spoken in quarters and never mixes the two units in one
 * sentence: «ساعة وربع» · «ساعتين» · «٣ ساعات وتلات أرباع». «٤ ساعات و٥٥ دقيقة»
 * is not a thing anyone says.
 */
export function durationAr(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 1) return "";
  if (total < 60) {
    const minutesWord = total === 1 ? "دقيقة" : total === 2 ? "دقيقتين" : total <= 10 ? "دقايق" : "دقيقة";
    if (total === 1) return "دقيقة واحدة";
    if (total === 2) return "دقيقتين";
    return `${num(total)} ${minutesWord}`;
  }
  /* To the nearest quarter of an hour: 4:55 is «٥ ساعات», 3:40 is «٣ ساعات
     وتلات أرباع», 3:45 is the same. */
  const quarters = Math.round(total / 15);
  const hours = Math.floor(quarters / 4);
  const rest = (quarters % 4) * 15;
  const word = rest === 15 ? "وربع" : rest === 30 ? "ونص" : rest === 45 ? "وتلات أرباع" : "";
  const head = hours === 1 ? "ساعة" : hours === 2 ? "ساعتين" : hours <= 10 ? `${num(hours)} ساعات` : `${num(hours)} ساعة`;
  if (!word) return head;
  return `${head} ${word}`;
}

/** A count of lessons, with the same 3–10 plural rule as the rest of the copy. */
export function lessonsAr(count: number): string {
  /* One word for the unit everywhere in the app: مهمة. «درس» is the book's own
     lesson, not the unit the plan counts in. */
  const n = Math.abs(Math.round(count));
  if (n === 1) return "مهمة واحدة";
  if (n === 2) return "مهمتين";
  if (n >= 3 && n <= 10) return `${num(n)} مهام`;
  return `${num(n)} مهمة`;
}

/** A count of tasks in the words Arabic actually uses for that number. */
export function tasksAr(count: number): string {
  const n = Math.abs(Math.round(count));
  if (n === 1) return TASK_FORMS.one;
  if (n === 2) return TASK_FORMS.two;
  if (n >= 3 && n <= 10) return `${num(n)} ${TASK_FORMS.few}`;
  return `${num(n)} ${TASK_FORMS.many}`;
}

/** A count of subjects in the words Arabic uses for that number. */
export function subjectsAr(count: number): string {
  const n = Math.abs(Math.round(count));
  if (n === 1) return "مادة واحدة";
  if (n === 2) return "مادتان";
  if (n >= 3 && n <= 10) return `${num(n)} مواد`;
  return `${num(n)} مادة`;
}

/**
 * A count in Arabic words, the only way the app speaks one.
 *
 * 1 is singular («دقيقة»), 2 is dual («دقيقتين»), 3 to 10 take the plural
 * («٥ دقايق»), and 11 and up take the singular accusative («١١ دقيقة»). Every
 * screen calls this: a number written by hand next to a fixed noun produced
 * «١ دقايق» and «٢ دروس».
 */
export function countAr(count: number, forms: { one: string; two: string; few: string; many: string }): string {
  const n = Math.abs(Math.round(count));
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n >= 3 && n <= 10) return `${num(n)} ${forms.few}`;
  return `${num(n)} ${forms.many}`;
}

export const MINUTE_FORMS = { one: "دقيقة", two: "دقيقتين", few: "دقايق", many: "دقيقة" };
export const TASK_FORMS = { one: "مهمة واحدة", two: "مهمتين", few: "مهام", many: "مهمة" };
