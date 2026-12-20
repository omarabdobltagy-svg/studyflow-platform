/**
 * Where the profile step stands, on this device.
 *
 * The account form is not the last thing a student sees: after it comes the
 * screen that makes the platform actually useful (guardian number, email, the
 * teacher of each subject). It can be skipped — nothing is a wall — and a
 * student who skips it is reminded once on a later visit, never on every open.
 */
const KEY = "sie:profile-step:v1";

export type ProfileStepState = {
  done: boolean;
  /** الفجوات اتظبطت مرة واحدة على الأقل. */
  gapsDone?: boolean;
  pending: boolean;
  reminded: boolean;
  skipAt: number;
};

const EMPTY: ProfileStepState = { done: false, pending: false, reminded: false, skipAt: 0 };

export function readProfileStep(): ProfileStepState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<ProfileStepState>;
    return {
      done: Boolean(parsed.done),
      gapsDone: Boolean(parsed.gapsDone),
      pending: Boolean(parsed.pending),
      reminded: Boolean(parsed.reminded),
      skipAt: Number(parsed.skipAt) || 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

function write(next: ProfileStepState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: the step still works for this session */
  }
}

export function isProfileDone(): boolean {
  return readProfileStep().done;
}

export function markProfileDone(): void {
  write({ done: true, pending: false, reminded: false, skipAt: 0 });
}

export function markProfileSkipped(): void {
  write({ done: false, pending: true, reminded: false, skipAt: Date.now() });
}

/**
 * True once, on a later visit: a skip in this same journey must not bounce the
 * student back to the screen he just left.
 */
export function consumeProfileReminder(): boolean {
  const state = readProfileStep();
  if (!state.pending || state.reminded) return false;
  if (Date.now() - state.skipAt < 10 * 60_000) return false;
  write({ ...state, reminded: true });
  return true;
}
