/**
 * Where a teacher platform may be read from. This is a hard rule, written down
 * in code because breaking it once cost a student his school account.
 *
 * What happened: a platform that needs the student's own login was opened from
 * a datacenter IP, far from his home connection. The platform read that as a
 * proxy or VPN, blocked his account, and said so. Several sessions made it
 * worse. If MEHWAR ever reads those platforms from our servers, every student
 * who uses MEHWAR gets the same block, and we will have cost them their school
 * accounts.
 *
 * So:
 * - Reads of an account-required platform originate on the student's phone and
 *   his own network, never on the worker, never on a server, never in a headless
 *   browser we run.
 * - No live platform session (cookie or token) is ever held server-side or
 *   replayed from our IP.
 * - A blocked read is reported plainly, once. There is no automatic retry.
 *
 * `assertServerMayFetch` is the guard a server-side read has to pass. Nothing in
 * the worker may call it for a platform host: the only legitimate server reads
 * in this product are public sources (YouTube RSS, public channel pages), and
 * those are not account-required platforms.
 */

/** Hosts whose content needs the student's own login, so only his device may read them. */
export const ACCOUNT_REQUIRED_PLATFORM_HOSTS: string[] = [
  "mrenglishawy.com",
  "bassthalk.com",
  "gomaa-elsayed.com",
  "barmagthalk.pyramitech.com",
];

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** True when the host, or a parent domain of it, is an account-required platform. */
export function isAccountRequiredPlatformHost(url: string): boolean {
  const host = hostOf(url);
  if (!host) return false;
  return ACCOUNT_REQUIRED_PLATFORM_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

export class ServerPlatformReadError extends Error {
  constructor(url: string) {
    super(
      `Refused: reading ${url} from the server is not allowed. Account-required platforms are read from the student's device only.`,
    );
    this.name = "ServerPlatformReadError";
  }
}

/**
 * The guard for a server-side fetch. It throws for any account-required
 * platform, so a future connector cannot quietly start reading one from our IP.
 */
export function assertServerMayFetch(url: string): void {
  if (isAccountRequiredPlatformHost(url)) throw new ServerPlatformReadError(url);
}

/** The outcomes a device-originated read can end in. `blocked` is terminal for that attempt. */
export type PlatformReadOutcome = "ok" | "blocked" | "signed_out" | "offline" | "unknown";

export interface PlatformReadState {
  platformKey: string;
  outcome: PlatformReadOutcome;
  /** What to tell the student, in his own words, without guessing a cause. */
  messageAr: string;
  at: string;
}

/**
 * How many times one device attempt may touch a platform. One. A retry loop
 * against a school platform is what turns a soft block into a hard one.
 */
export const PLATFORM_READ_MAX_ATTEMPTS = 1;

export function platformReadMessageAr(outcome: PlatformReadOutcome): string {
  switch (outcome) {
    case "ok":
      return "القراءة تمت من جهازك.";
    case "blocked":
      return "المنصة رفضت الدخول من جهازك. مش هنحاول تاني لوحدنا — افتح المنصة بنفسك، ولو قالت إن فيه بروكسي أو VPN اقفل أي VPN على جهازك الأول.";
    case "signed_out":
      return "المنصة بتطلب تسجيل دخول. سجّل دخولك عليها بنفسك على جهازك.";
    case "offline":
      return "مفيش نت على جهازك دلوقتي.";
    default:
      return "معرفناش نقرأ المنصة من جهازك. جرّب تفتحها بنفسك.";
  }
}
