/**
 * One counter for the whole journey.
 *
 * The order Omar set: welcome → the quick details → the account → completing
 * the profile → the detailed settings. Every screen that shows a step number
 * reads it from here, so no screen can claim to be the fourth of three: the
 * questions inside the details step are questions, not steps.
 */
import { arDigits } from "../../copy/ar";

export const JOURNEY = [
  "الترحيب",
  "التفاصيل السريعة",
  "الحساب",
  "إكمال الملف",
  "التفاصيل التفصيلية",
] as const;

export type JourneyKey = "welcome" | "details" | "account" | "profile" | "settings";

const POSITION: Record<JourneyKey, number> = {
  welcome: 1,
  details: 2,
  account: 3,
  profile: 4,
  settings: 5,
};

export function journeyLabel(key: JourneyKey): string {
  const index = POSITION[key];
  return `الخطوة ${arDigits(index)} من ${arDigits(JOURNEY.length)} · ${JOURNEY[index - 1]}`;
}

export function journeyKicker(key: JourneyKey): string {
  const index = POSITION[key];
  return `الخطوة ${arDigits(index)} من ${arDigits(JOURNEY.length)}`;
}
