/**
 * One counter for the whole journey, and the journey is three steps.
 *
 * Omar's correction (Dec 20): the account is not a step of its own — it is the
 * end of the quick details, and completing the profile is the same thing as
 * choosing the detailed settings. So: welcome → details + account → finish the
 * profile. Every screen reads its number from here, so no screen can claim to
 * be the fourth of three.
 */
import { arDigits } from "../../copy/ar";

export const JOURNEY = ["الترحيب", "التفاصيل والحساب", "إكمال الملف"] as const;

export type JourneyKey = "welcome" | "details" | "account" | "profile" | "settings";

const POSITION: Record<JourneyKey, number> = {
  welcome: 1,
  details: 2,
  account: 2,
  profile: 3,
  settings: 3,
};

export function journeyLabel(key: JourneyKey): string {
  const index = POSITION[key];
  /* أرقام عربية: «الخطوة ٢ من ٣»، زي باقي الشاشة. */
  return `الخطوة ${arDigits(index)} من ${arDigits(JOURNEY.length)} · ${JOURNEY[index - 1]}`;
}

export function journeyKicker(key: JourneyKey): string {
  const index = POSITION[key];
  return `الخطوة ${arDigits(index)} من ${arDigits(JOURNEY.length)}`;
}
